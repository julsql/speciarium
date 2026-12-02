import secrets

from django.db import migrations

SHORT_TOKEN_LENGTH = 11  # longueur de secrets.token_urlsafe(8)


def shorten_tokens(apps, schema_editor):
    AppUser = apps.get_model('main', 'AppUser')
    used = set(AppUser.objects.values_list('retrospective_share_token', flat=True))
    for user in AppUser.objects.all().only('id', 'retrospective_share_token'):
        if len(user.retrospective_share_token) <= SHORT_TOKEN_LENGTH:
            continue
        token = secrets.token_urlsafe(8)
        while token in used:
            token = secrets.token_urlsafe(8)
        used.add(token)
        user.retrospective_share_token = token
        user.save(update_fields=['retrospective_share_token'])


class Migration(migrations.Migration):

    dependencies = [
        ('main', '0011_alter_appuser_retrospective_share_token'),
    ]

    operations = [
        migrations.RunPython(shorten_tokens, migrations.RunPython.noop),
    ]
