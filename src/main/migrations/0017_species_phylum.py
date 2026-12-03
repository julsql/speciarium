from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('main', '0016_photo_pinned'),
    ]

    operations = [
        migrations.AddField(
            model_name='species',
            name='phylum',
            field=models.CharField(blank=True, db_default='', default='', max_length=255, verbose_name='Embranchement'),
        ),
    ]
