from datetime import date
from importlib import import_module
from unittest import mock

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase, override_settings
from django.urls import reverse

from main.core.frontend.profile.retrospective_period import (
    is_retrospective_season,
    retrospective_year,
)
from main.models.collection import Collection
from main.models.map_tiles import MapTiles
from main.models.theme import Theme

STATIC_STORAGE = {
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"}
}


class RetrospectivePeriodTests(SimpleTestCase):
    def test_season_covers_december_and_january_first(self):
        self.assertTrue(is_retrospective_season(date(2026, 12, 1)))
        self.assertTrue(is_retrospective_season(date(2026, 12, 31)))
        self.assertTrue(is_retrospective_season(date(2027, 1, 1)))

    def test_season_excludes_other_days(self):
        self.assertFalse(is_retrospective_season(date(2026, 11, 30)))
        self.assertFalse(is_retrospective_season(date(2027, 1, 2)))
        self.assertFalse(is_retrospective_season(date(2026, 6, 15)))

    def test_year_on_january_first_is_previous_year(self):
        self.assertEqual(retrospective_year(date(2027, 1, 1)), 2026)
        self.assertEqual(retrospective_year(date(2026, 12, 15)), 2026)


@override_settings(STORAGES=STATIC_STORAGE)
class RetrospectiveLinkVisibilityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        MapTiles.objects.get_or_create(
            name="default", defaults={"description": "d", "server": "https://tiles.example.com"}
        )
        Theme.objects.get_or_create(name="default", defaults={"description": "d", "sheet": "main-old"})
        collection = Collection.objects.create(title="Collection d'alice")
        cls.user = get_user_model().objects.create_user(
            username="alice", email="alice@example.com", password="pwd-123456",
            current_collection=collection,
        )
        collection.owner = cls.user
        collection.save()
        collection.accounts.add(cls.user)

    def setUp(self):
        self.client.force_login(self.user)

    def _profile_with_today(self, today):
        with mock.patch(
            "main.core.frontend.profile.retrospective_period.today_local", return_value=today
        ):
            return self.client.get(reverse("profile"))

    def test_link_shown_in_december(self):
        response = self._profile_with_today(date(2026, 12, 2))
        self.assertContains(response, reverse("retrospective"))
        self.assertContains(response, "récap 2026")

    def test_link_shown_on_january_first_with_previous_year(self):
        response = self._profile_with_today(date(2027, 1, 1))
        self.assertContains(response, "récap 2026")

    def test_link_hidden_outside_season(self):
        response = self._profile_with_today(date(2026, 11, 30))
        self.assertNotContains(response, reverse("retrospective") + '"')

    def test_banner_shown_in_december(self):
        response = self._profile_with_today(date(2026, 12, 15))
        self.assertContains(response, 'id="retrospective-banner"')
        self.assertContains(response, "Ton récap 2026 est prêt")

    def test_banner_hidden_outside_season(self):
        response = self._profile_with_today(date(2026, 11, 30))
        self.assertNotContains(response, 'id="retrospective-banner"')

    def test_banner_hidden_on_retrospective_page(self):
        with mock.patch(
            "main.core.frontend.profile.retrospective_period.today_local",
            return_value=date(2026, 12, 15),
        ):
            response = self.client.get(reverse("retrospective"))
        self.assertNotContains(response, 'id="retrospective-banner"')

    def test_banner_hidden_for_anonymous_users(self):
        self.client.logout()
        with mock.patch(
            "main.core.frontend.profile.retrospective_period.today_local",
            return_value=date(2026, 12, 15),
        ):
            response = self.client.get(reverse("retrospective_shared", args=[self.user.retrospective_share_token]))
        self.assertNotContains(response, 'id="retrospective-banner"')

    def test_retrospective_page_targets_previous_year_on_january_first(self):
        with mock.patch(
            "main.core.frontend.profile.profile.today_local", return_value=date(2027, 1, 1)
        ):
            response = self.client.get(reverse("retrospective"))
        self.assertEqual(response.context["year"], 2026)


class ShortenTokensMigrationTests(TestCase):
    def test_long_tokens_are_shortened_and_unique(self):
        User = get_user_model()
        long_tokens = ["a" * 43, "b" * 43]
        for i, token in enumerate(long_tokens):
            u = User.objects.create_user(username=f"u{i}", email=f"u{i}@x.com", password="pwd-123456")
            User.objects.filter(pk=u.pk).update(retrospective_share_token=token)

        migration = import_module("main.migrations.0012_shorten_retrospective_share_tokens")
        migration.shorten_tokens(django_apps, None)

        tokens = list(User.objects.values_list("retrospective_share_token", flat=True))
        self.assertTrue(all(len(t) == 11 for t in tokens))
        self.assertEqual(len(tokens), len(set(tokens)))
