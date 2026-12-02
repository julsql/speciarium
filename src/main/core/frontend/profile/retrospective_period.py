"""Fenêtre d'affichage du récap annuel : du 1er décembre au 1er janvier inclus."""
from datetime import date, datetime
from zoneinfo import ZoneInfo

SITE_TZ = ZoneInfo("Europe/Paris")


def today_local() -> date:
    return datetime.now(SITE_TZ).date()


def is_retrospective_season(day: date) -> bool:
    return day.month == 12 or (day.month == 1 and day.day == 1)


def retrospective_year(day: date) -> int:
    """Le 1er janvier, le récap porte encore sur l'année qui vient de se terminer."""
    return day.year - 1 if (day.month == 1 and day.day == 1) else day.year


def retrospective_context(request) -> dict:
    today = today_local()
    return {
        "show_retrospective_link": is_retrospective_season(today),
        "retrospective_year": retrospective_year(today),
    }
