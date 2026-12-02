from django.db import models

from main.models import AppUser
from main.models.collection import Collection


class UploadAction(models.Model):
    upload_id = models.UUIDField(primary_key=True)
    user = models.ForeignKey(AppUser, on_delete=models.CASCADE)
    collection = models.ForeignKey(Collection, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    images_uploaded = models.PositiveIntegerField(default=0)
    images_deleted = models.PositiveIntegerField(default=0)
    images_changed = models.PositiveIntegerField(default=0)

    # Suivi de l'upload asynchrone (backend Quarkus). « done » par défaut :
    # l'upload synchrone de Django est terminé quand la requête répond.
    STATUS_CHOICES = [
        ("running", "En cours"),
        ("finalizing", "Finalisation"),
        ("done", "Terminé"),
        ("failed", "Échec"),
        ("cancelling", "Annulation"),
        ("cancelled", "Annulé"),
    ]
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default="done", db_default="done")
    total = models.PositiveIntegerField(default=0, db_default=0)
    processed = models.PositiveIntegerField(default=0, db_default=0)
    failed = models.PositiveIntegerField(default=0, db_default=0)
    # liste JSON [{"path": ..., "message": ...}] (texte pour rester lisible par les deux stacks)
    errors = models.TextField(default="[]", db_default="[]", blank=True)
