# Upload v2 — contrat front / back

Objectif : rapide (parallèle, pas de double redimensionnement, taxonomie résolue une fois),
résilient (asynchrone, idempotent, reprise, suppressions en dernier), mêmes règles que Django.

## Déroulé client
1. `POST /api/collections/{id}/clean` (AVANT le diff, comme Django).
2. `GET /api/photos/hash?collection_id={id}` → `{ keys: ["chemin:sha256", ...] }` (collection explicite, plus la collection active).
3. Analyse locale en parallèle (pool 4–8) : sha256, redimensionnement 1000px, EXIF (date DateTimeOriginal → Digitized → DateTime, GPS) lu via `exifr` sur le fichier d'origine.
4. Confirmation utilisateur (ajouts / modifs / suppressions).
5. Lots de 25 images : `POST /api/upload-images/{collectionId}` multipart
   - `upload_id` (UUID, le même pour tous les lots), `metadata` (JSON tableau aligné sur `images`), `images`.
   - Le champ `imageToDelete` n'est PLUS envoyé ici.
   - Réponse **202** `{ uploadId, accepted, skipped }` : fichiers mis en file côté serveur
     (déjà présents `(collection, chemin, hash)` → `skipped`, idempotent : un lot renvoyé après retry ne crée pas de doublon).
   - Retry avec backoff exponentiel (3 essais, 1s/3s/9s) sur erreur réseau / 5xx / 429 ; 4xx = échec définitif.
6. `POST /api/upload-images/{collectionId}/finalize` JSON `{ "upload_id": "...", "imageToDelete": ["chemin:hash", ...] }`
   → 202. Le serveur applique les suppressions APRÈS le traitement de toutes les images de l'upload,
   puis nettoie la collection, puis passe le statut à `done`.
7. Annulation possible jusqu'à l'application de la finalisation : voir « Annulation ».
8. Suivi : WebSocket `/ws/progress/{uploadId}` (messages JSON `{"type":"status", ...UploadStatus}`)
   + repli/reprise : `GET /api/upload-images/status/{uploadId}` → `UploadStatus`.

## UploadStatus
```json
{
  "uploadId": "uuid", "collectionId": 1,
  "status": "running" | "finalizing" | "done" | "failed" | "cancelling" | "cancelled",
  "total": 120, "processed": 80,
  "added": 70, "changed": 5, "deleted": 3, "failed": 2,
  "errors": [{ "path": "France/Bretagne/Erithacus rubecula 1.jpg", "message": "Image illisible" }]
}
```
`total` = images acceptées en file ; `processed` inclut réussites et échecs.
`finalizing` = finalisation demandée ; elle ne s'APPLIQUE (suppressions, nettoyage) qu'une fois
la file vide. Statuts terminaux : `done`, `failed`, `cancelled`.

## Annulation
Objectif : après annulation, la collection est EXACTEMENT dans son état d'avant l'import.

`POST /api/upload-images/{collectionId}/cancel` JSON `{ "upload_id": "..." }` (propriétaire, pas le compte témoin,
mêmes contrôles que finalize).
- **202** `UploadStatus` (`cancelling`, ou `cancelled` si rien à défaire) : accepté si le statut est `running`, ou
  `finalizing` tant que l'application de la finalisation n'a pas commencé. Idempotent sur `cancelling`/`cancelled`.
  `upload_id` inconnu (aucun lot reçu) → UploadAction créée directement `cancelled`.
- **409** `upload_finalizing` (« Trop tard pour annuler : l'import est en cours de finalisation. ») une fois les
  suppressions en cours d'application ; `upload_finished` si `done`/`failed`.
- Ensuite, tout lot ou finalize sur cet `upload_id` → **409** `upload_closed` (« Cet envoi a été annulé. »).

Côté serveur :
- Lot / finalize / annulation sont sérialisés par upload (verrou) : aucun lot ne peut être mis en file après l'annulation.
- Les workers vérifient le drapeau d'annulation avant chaque image (et avant la pré-résolution des espèces) ;
  le rollback attend la fin des images en vol, qui sont défaites avec le reste.
- **Traitement non destructif avant la finalisation** : une photo modifiée (même chemin, autre hash) insère une
  nouvelle ligne, l'ancienne n'est supprimée qu'à la finalisation (renommage : l'ancien chemin reste intact jusque-là).
  Avant d'écrire les fichiers d'une image, le staging journalise l'existant :
  `staging/{uploadId}/backup/{vignettes|small}/{chemin}` (copie du fichier écrasé) ou
  `staging/{uploadId}/created/{vignettes|small}/{chemin}` (marqueur : fichier absent) ; seul le premier passage compte.
  Les espèces créées pour l'upload sont notées dans `staging/{uploadId}/species.txt`.
- Rollback : suppression des photos de l'upload, des espèces devenues vides parmi les leurs et celles du journal,
  remise à zéro de `added`/`changed`/`deleted` ; restauration des fichiers sauvegardés, suppression des fichiers
  créés (et des dossiers vidés) ; suppression du staging ; statut `cancelled` (poussé en WS).
- À la finalisation, le staging (journal compris) est supprimé.
- Démarrage : les uploads `cancelling` reprennent leur rollback (idempotent) ; les stagings restants d'uploads
  `cancelled` sont supprimés.

Côté client :
- Bouton « Annuler l'import » à chaque étape (analyse, confirmation, envoi, traitement serveur), avec confirmation
  en ligne dans l'indicateur ; masqué une fois la finalisation appliquée (`finalizing` et tout traité) ou terminée.
- Analyse / confirmation : arrêt local, aucun appel serveur.
- Sinon : `AbortController` (requêtes en vol + boucle de retry interrompues, aucun lot suivant), appel `cancel` avec
  retry, session localStorage effacée, `beforeunload` retiré ; suivi jusqu'à `cancelled` puis toast
  « Import annulé : aucune modification n'a été appliquée. ». 409 finalizing/finished → message « trop tard »,
  le suivi continue. Une session reprise après rechargement propose aussi l'annulation.

## Reprise
- Le client mémorise `{uploadId, collectionId}` en localStorage tant que le statut n'est pas `done`/`failed`/`cancelled` ;
  au rechargement il relit le statut et affiche l'indicateur.
- Les images pas encore envoyées ne peuvent pas être relues par le navigateur : l'indicateur propose de
  relancer l'import du dossier (le diff idempotent n'enverra que le manquant).
- Côté serveur, les images en file sont stockées dans un dossier de staging persistant
  (`${media}/staging/{uploadId}/`) ; au démarrage, les uploads `running`/`finalizing` sont repris
  (et les rollbacks `cancelling`, cf. « Annulation »).
- `beforeunload` pendant l'ENVOI des lots (pas pendant le traitement serveur, qui continue seul).

## Règles conservées (parité Django)
- Convention `Pays/[Région/]Genre espèce (détails) id.ext`, fichiers à la racine ignorés et comptés, fichiers cachés ignorés.
- Extensions : jpg, jpeg, png, gif, bmp, webp (webp lu côté serveur via TwelveMonkeys).
- Compteurs : hashes existants lus AVANT suppressions ; renommage = modifié.
- Le fichier reçu (déjà 1000px) est stocké tel quel comme « small » ; seule la vignette 300 est générée.
- Chemins : `normalize()` + `startsWith(racine)` sinon rejet.
