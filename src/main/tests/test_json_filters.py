from datetime import date, datetime

from django.test import SimpleTestCase

from main.templatetags.json_filters import format_french_date, fr_pluralize, get_info


class FormatFrenchDateTests(SimpleTestCase):
    def test_date_object(self):
        self.assertEqual(format_french_date(date(2023, 11, 17)), "17/11/2023")

    def test_datetime_object(self):
        self.assertEqual(format_french_date(datetime(2023, 11, 17, 8, 30)), "17/11/2023")

    def test_iso_string(self):
        self.assertEqual(format_french_date("2023-11-17"), "17/11/2023")

    def test_already_french_string(self):
        self.assertEqual(format_french_date("17/11/2023"), "17/11/2023")

    def test_empty_value(self):
        self.assertEqual(format_french_date(""), "")
        self.assertEqual(format_french_date(None), "")

    def test_unparsable_value_is_returned_as_is(self):
        self.assertEqual(format_french_date("hiver 2023"), "hiver 2023")


class GetInfoTests(SimpleTestCase):
    def test_info_uses_french_date_format(self):
        info = get_info({"date": date(2023, 11, 17), "country": "Grèce"})
        self.assertEqual(info, "Photo prise le 17/11/2023 en Grèce")

    def test_info_with_region_and_details(self):
        info = get_info({
            "date": "2023-11-17",
            "country": "Grèce",
            "region": "Crète",
            "details": "Sur un mur.",
        })
        self.assertEqual(info, "Photo prise le 17/11/2023 en Grèce (Crète). Sur un mur.")


class FrPluralizeTests(SimpleTestCase):
    def test_zero_and_one_are_singular(self):
        self.assertEqual(fr_pluralize(0), "")
        self.assertEqual(fr_pluralize(1), "")

    def test_two_and_more_are_plural(self):
        self.assertEqual(fr_pluralize(2), "s")
        self.assertEqual(fr_pluralize(42), "s")

    def test_custom_suffix(self):
        self.assertEqual(fr_pluralize(3, "x"), "x")

    def test_invalid_value(self):
        self.assertEqual(fr_pluralize(None), "")
        self.assertEqual(fr_pluralize("abc"), "")
