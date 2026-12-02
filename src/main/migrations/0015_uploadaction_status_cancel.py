# Statuts d'annulation de l'upload asynchrone (backend Quarkus).
# Changement de choices uniquement : aucune modification du schéma SQL.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('main', '0014_uploadaction_status_photos_indexes'),
    ]

    operations = [
        migrations.AlterField(
            model_name='uploadaction',
            name='status',
            field=models.CharField(choices=[('running', 'En cours'), ('finalizing', 'Finalisation'), ('done', 'Terminé'), ('failed', 'Échec'), ('cancelling', 'Annulation'), ('cancelled', 'Annulé')], default='done', db_default='done', max_length=16),
        ),
    ]
