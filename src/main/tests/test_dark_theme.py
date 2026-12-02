from django.test import TestCase
from django.urls import reverse

from main.models.theme import Theme
from main.models.user import AppUser


class DarkThemeTests(TestCase):
    def test_migration_adds_dark_theme_with_default_sheet(self):
        dark = Theme.objects.get(name="dark")
        self.assertEqual(dark.sheet, "main-old")

    def test_dark_theme_hidden_from_django_profile(self):
        user = AppUser.objects.create_user(username="sombre", email="sombre@test.local", password="motdepasse123")
        self.client.force_login(user)
        response = self.client.get(reverse("profile"))
        self.assertEqual(response.status_code, 200)
        names = [t.name for t in response.context["all_themes"]] if "all_themes" in response.context else None
        if names is not None:
            self.assertNotIn("dark", names)
        self.assertNotContains(response, "Thème sombre")
