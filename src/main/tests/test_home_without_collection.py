from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse

from main.models.map_tiles import MapTiles
from main.models.theme import Theme

STATIC_STORAGE = {
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"}
}


@override_settings(STORAGES=STATIC_STORAGE)
class HomeWithoutCollectionTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        MapTiles.objects.get_or_create(
            name="default", defaults={"description": "d", "server": "https://tiles.example.com"}
        )
        Theme.objects.get_or_create(name="default", defaults={"description": "d", "sheet": "main-old"})
        cls.user = get_user_model().objects.create_user(
            username="nocoll", email="nocoll@example.com", password="pwd-123456"
        )

    def test_dashboard_renders_for_user_without_any_collection(self):
        self.client.force_login(self.user)
        response = self.client.get(reverse("home"))
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.context["collection_is_empty"])

    def test_dashboard_with_filters_for_user_without_any_collection(self):
        self.client.force_login(self.user)
        response = self.client.get(reverse("home"), {"species": "Chloris"})
        self.assertEqual(response.status_code, 200)
