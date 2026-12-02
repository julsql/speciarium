from django.db import migrations

# Thème sombre de la refonte React. Côté Django, il n'existe pas de feuille
# sombre : on pointe sur la feuille par défaut pour que l'ancienne app reste
# lisible pendant la transition (le thème est masqué de son profil).
DARK = {"name": "dark", "description": "Thème sombre", "sheet": "main-old"}


def add_dark_theme(apps, schema_editor):
    Theme = apps.get_model("main", "Theme")
    Theme.objects.get_or_create(name=DARK["name"], defaults=DARK)


def remove_dark_theme(apps, schema_editor):
    Theme = apps.get_model("main", "Theme")
    AppUser = apps.get_model("main", "AppUser")
    dark = Theme.objects.filter(name=DARK["name"]).first()
    if dark is None:
        return
    AppUser.objects.filter(theme=dark).update(theme=Theme.objects.filter(name="default").first())
    dark.delete()


class Migration(migrations.Migration):
    dependencies = [("main", "0012_shorten_retrospective_share_tokens")]

    operations = [migrations.RunPython(add_dark_theme, remove_dark_theme)]
