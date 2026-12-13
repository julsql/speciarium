# Rattrapage des embranchements (phylum)

Les nouvelles espèces reçoivent leur embranchement à l'upload (iNaturalist, puis GBIF pour les
rangs manquants). Pour les espèces créées avant la migration `0017_species_phylum`, un
superutilisateur lance le rattrapage depuis le navigateur connecté (console, même origine) :

```js
// 1. Simulation (rien n'est écrit) : 2 s entre deux espèces (limite iNaturalist)
await fetch('/api/admin/taxonomy/phylum?dry_run=true', { method: 'POST' })
// 2. Avancement et rapport : UPDATED / MISMATCH / NOT_FOUND / UNVERIFIABLE / ERROR
await (await fetch('/api/admin/taxonomy/phylum')).json()
// 3. Écriture réelle, une fois le rapport relu
await fetch('/api/admin/taxonomy/phylum?dry_run=false', { method: 'POST' })
```

L'embranchement n'est écrit que si la lignée retrouvée concorde avec la base (règne, classe,
ordre, famille identiques quand ils sont renseignés des deux côtés, au moins un comparé), et
seulement s'il est encore vide. Les écarts sont listés (`MISMATCH`) pour correction manuelle.
Côté serveur, sans session : variable `SPECIARIUM_BACKFILL_PHYLUM=dry-run` (ou `apply`) sur le
Deployment `speciarium-backend`, rapport dans les logs, puis retirer la variable.

Le traitement tourne en mémoire dans le backend : un redéploiement l'interrompt, il suffit de le
relancer (il ne reprend que les espèces encore sans embranchement).
