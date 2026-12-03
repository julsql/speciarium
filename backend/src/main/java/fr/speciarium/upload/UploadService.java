package fr.speciarium.upload;

import com.fasterxml.jackson.databind.ObjectMapper;
import fr.speciarium.common.ApiError;
import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.Photo;
import fr.speciarium.model.Species;
import fr.speciarium.model.UploadAction;
import io.quarkus.narayana.jta.QuarkusTransaction;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import org.jboss.logging.Logger;

import java.sql.SQLException;
import java.time.LocalDate;
import java.util.*;
import java.util.function.Supplier;

/**
 * Opérations en base de l'upload v2 (port de upload_images_endpoint.py,
 * delete_images, add_specie/add_photo, reassign_rename_origins).
 * Une transaction courte par opération ; aucune I/O réseau ou disque dedans.
 */
@ApplicationScoped
public class UploadService {

    private static final Logger LOG = Logger.getLogger(UploadService.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    static final int MAX_ERRORS = 500;
    private static final int CHUNK = 500;

    public record ImageMeta(
        String filepath,
        String hash,
        String datetime,
        Double latitude,
        Double longitude
    ) {}

    /** Données d'une photo prête à être insérée. */
    public record NewPhoto(String hash, PhotoMetadataExtractor.Location location, String details,
                           LocalDate date, double[] gps, String photoUrl, String thumbnailUrl) {}

    public enum Outcome { ADDED, CHANGED, SKIPPED }

    /** Lignes supprimées : (hash, upload d'origine) et chemins relatifs concernés. */
    public record Deletion(List<Map.Entry<String, UUID>> origins, Set<String> paths) {}

    // ── UploadAction ────────────────────────────────────────────────

    /**
     * Crée l'UploadAction (statut `running`) ou vérifie qu'elle appartient bien
     * à cet utilisateur et à cette collection. Renvoie le statut courant.
     */
    @Transactional
    public String ensureUploadAction(UUID uploadId, Long userId, Long collectionId) {
        return ensureUploadAction(uploadId, userId, collectionId, UploadAction.STATUS_RUNNING);
    }

    /** Variante avec le statut initial si l'UploadAction n'existe pas encore (annulation avant tout lot). */
    @Transactional
    public String ensureUploadAction(UUID uploadId, Long userId, Long collectionId, String initialStatus) {
        UploadAction action = UploadAction.findById(uploadId);
        if (action == null) {
            action = new UploadAction();
            action.uploadId = uploadId;
            action.user = AppUser.findById(userId);
            action.collection = Collection.findById(collectionId);
            action.status = initialStatus;
            action.persist();
            LOG.infof("UploadAction créé: %s (user=%d, collection=%d)", uploadId, userId, collectionId);
            return action.status;
        }
        if (!action.user.id.equals(userId) || !action.collection.id.equals(collectionId)) {
            throw new ApiError(409, "upload_id_conflict", "Cet identifiant d'envoi appartient à un autre import.");
        }
        return action.status;
    }

    @Transactional
    public void addTotal(UUID uploadId, int accepted) {
        if (accepted <= 0) return;
        UploadAction.update("total = total + ?1 where uploadId = ?2", accepted, uploadId);
    }

    @Transactional
    public void setStatus(UUID uploadId, String status) {
        UploadAction.update("status = ?1 where uploadId = ?2", status, uploadId);
    }

    /** Transition atomique `from` → `to` ; false si le statut courant n'est pas `from`. */
    @Transactional
    public boolean transition(UUID uploadId, String from, String to) {
        return UploadAction.update("status = ?1 where uploadId = ?2 and status = ?3", to, uploadId, from) > 0;
    }

    @Transactional
    public Optional<UploadStatus> status(UUID uploadId) {
        UploadAction a = UploadAction.findById(uploadId);
        if (a == null) return Optional.empty();
        return Optional.of(new UploadStatus(a.uploadId, a.collection.id, a.status, a.total, a.processed,
            a.imagesUploaded, a.imagesChanged, a.imagesDeleted, a.failed, parseErrors(a.errors)));
    }

    /** Propriétaire de l'upload (null s'il n'existe pas). */
    @Transactional
    public Long ownerOf(UUID uploadId) {
        UploadAction a = UploadAction.findById(uploadId);
        return a == null ? null : a.user.id;
    }

    @Transactional
    public List<UUID> unfinished() {
        return withStatus(UploadAction.STATUS_RUNNING, UploadAction.STATUS_FINALIZING);
    }

    @Transactional
    public List<UUID> withStatus(String... statuses) {
        return UploadAction.<UploadAction>list("status in ?1", List.of(statuses))
            .stream().map(a -> a.uploadId).toList();
    }

    @Transactional
    public Long collectionOf(UUID uploadId) {
        UploadAction a = UploadAction.findById(uploadId);
        return a == null ? null : a.collection.id;
    }

    /** Échec d'une image : compté comme traité, erreur ajoutée (atomique, bornée). */
    @Transactional
    public void recordFailure(UUID uploadId, String path, String message) {
        String error;
        try {
            error = JSON.writeValueAsString(List.of(new UploadStatus.ImageError(path, message)));
        } catch (Exception e) {
            error = "[]";
        }
        em().createNativeQuery("""
                update main_uploadaction
                set processed = processed + 1, failed = failed + 1,
                    errors = case when jsonb_array_length(cast(errors as jsonb)) < ?1
                             then cast(cast(errors as jsonb) || cast(?2 as jsonb) as text)
                             else errors end
                where upload_id = ?3""")
            .setParameter(1, MAX_ERRORS)
            .setParameter(2, error)
            .setParameter(3, uploadId)
            .executeUpdate();
    }

    /** Erreur globale (finalisation) : ajoutée sans toucher aux compteurs d'images. */
    @Transactional
    public void fail(UUID uploadId, String message) {
        UploadAction a = UploadAction.findById(uploadId);
        if (a == null) return;
        List<UploadStatus.ImageError> errors = new ArrayList<>(parseErrors(a.errors));
        errors.add(new UploadStatus.ImageError("", message));
        a.errors = writeErrors(errors);
        a.status = UploadAction.STATUS_FAILED;
    }

    // ── Photos ──────────────────────────────────────────────────────

    /** Clés `thumbnail\nhash` déjà en base parmi les vignettes données. */
    @Transactional
    public Set<String> existingKeys(Long collectionId, java.util.Collection<String> thumbnails) {
        Set<String> keys = new HashSet<>();
        for (List<String> chunk : chunks(new ArrayList<>(thumbnails))) {
            em().createQuery("select p.thumbnail, p.hash from Photo p "
                    + "where p.collection.id = :c and p.thumbnail in :t", Object[].class)
                .setParameter("c", collectionId).setParameter("t", chunk)
                .getResultList()
                .forEach(r -> keys.add(r[0] + "\n" + r[1]));
        }
        return keys;
    }

    /**
     * Insère la photo et met à jour les compteurs dans la même transaction.
     * Idempotent : (collection, vignette, hash) déjà présent → SKIPPED, rien n'est compté.
     * « Nouvelle » = hash absent de la collection hors de cet upload (les suppressions
     * n'ont lieu qu'à la finalisation : un renommage est donc compté « modifié »).
     */
    @Transactional(Transactional.TxType.REQUIRES_NEW)
    public Outcome persistPhoto(UUID uploadId, Long collectionId, Long speciesId, NewPhoto data) {
        long present = Photo.count("collection.id = ?1 and thumbnail = ?2 and hash = ?3",
            collectionId, data.thumbnailUrl(), data.hash());
        if (present > 0) return Outcome.SKIPPED;

        boolean known = Photo.count(
            "collection.id = ?1 and hash = ?2 and (uploadAction is null or uploadAction.uploadId <> ?3)",
            collectionId, data.hash(), uploadId) > 0;

        Photo photo = new Photo();
        photo.year = data.date() != null ? data.date().getYear() : null;
        photo.date = data.date();
        photo.latitude = data.gps() != null ? data.gps()[0] : null;
        photo.longitude = data.gps() != null ? data.gps()[1] : null;
        photo.continent = data.location().continent();
        photo.country = data.location().country();
        photo.region = data.location().region();
        photo.specie = em().getReference(Species.class, speciesId);
        photo.photo = data.photoUrl();
        photo.thumbnail = data.thumbnailUrl();
        photo.hash = data.hash();
        photo.details = data.details();
        photo.collection = em().getReference(Collection.class, collectionId);
        photo.uploadAction = em().getReference(UploadAction.class, uploadId);
        photo.persist();

        UploadAction.update("processed = processed + 1, imagesUploaded = imagesUploaded + ?1, "
                + "imagesChanged = imagesChanged + ?2 where uploadId = ?3",
            known ? 0 : 1, known ? 1 : 0, uploadId);
        return known ? Outcome.CHANGED : Outcome.ADDED;
    }

    /** Une image en file déjà présente en base : comptée traitée sans rien insérer. */
    @Transactional
    public void countProcessed(UUID uploadId) {
        UploadAction.update("processed = processed + 1 where uploadId = ?1", uploadId);
    }

    // ── Espèces ─────────────────────────────────────────────────────

    @Transactional
    public Map<String, Long> speciesIds(java.util.Collection<String> latinNames) {
        Map<String, Long> ids = new HashMap<>();
        for (List<String> chunk : chunks(new ArrayList<>(new HashSet<>(latinNames)))) {
            em().createQuery("select s.latinName, s.id from Species s where s.latinName in :n", Object[].class)
                .setParameter("n", chunk).getResultList()
                .forEach(r -> ids.put((String) r[0], (Long) r[1]));
        }
        return ids;
    }

    /**
     * Find-or-create : la taxonomie est résolue HORS transaction ; une violation de
     * l'unicité de latin_name (worker ou ancienne app concurrents) relance la recherche.
     */
    public Long findOrCreateSpecies(String latinName, Supplier<TaxonomyService.Taxonomy> taxonomy) {
        return findOrCreateSpecies(latinName, taxonomy, null);
    }

    /**
     * `beforeCreate` est appelé AVANT la création (journal d'annulation) : une espèce
     * journalisée mais déjà existante n'est supprimée au rollback que si elle est vide.
     */
    public Long findOrCreateSpecies(String latinName, Supplier<TaxonomyService.Taxonomy> taxonomy,
                                    java.util.function.Consumer<String> beforeCreate) {
        Long id = speciesIds(List.of(latinName)).get(latinName);
        if (id != null) return id;
        TaxonomyService.Taxonomy t = taxonomy.get();
        if (beforeCreate != null) beforeCreate.accept(latinName);
        for (int attempt = 0; attempt < 3; attempt++) {
            try {
                return QuarkusTransaction.requiringNew().call(() -> {
                    Species existing = Species.findByLatinName(latinName);
                    if (existing != null) return existing.id;
                    Species s = new Species();
                    s.latinName = latinName;
                    s.genus = t.genus();
                    s.species = t.species();
                    s.kingdom = t.kingdom();
                    s.phylum = t.phylum();
                    s.classField = t.classField();
                    s.orderField = t.orderField();
                    s.family = t.family();
                    s.frenchName = t.frenchName();
                    s.persist();
                    s.flush();
                    LOG.infof("Espèce créée : %s", latinName);
                    return s.id;
                });
            } catch (RuntimeException e) {
                if (!isUniqueViolation(e)) throw e;
                LOG.debugf("Espèce %s créée en parallèle, nouvelle lecture", latinName);
            }
        }
        id = speciesIds(List.of(latinName)).get(latinName);
        if (id == null) throw new IllegalStateException("Espèce introuvable après création : " + latinName);
        return id;
    }

    static boolean isUniqueViolation(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof SQLException sql && "23505".equals(sql.getSQLState())) return true;
            if (t instanceof org.hibernate.exception.ConstraintViolationException) return true;
        }
        return false;
    }

    // ── Suppressions ────────────────────────────────────────────────

    /**
     * Supprime en une transaction, par lots, les lignes `chemin:hash` puis les espèces
     * devenues vides. Les fichiers sont supprimés par l'appelant APRÈS le commit.
     */
    @Transactional
    public Deletion deleteRows(List<String> keys, Long collectionId) {
        Map<String, Set<String>> hashesByThumb = new LinkedHashMap<>();
        Map<String, String> pathByThumb = new HashMap<>();
        for (String key : keys) {
            int sep = key == null ? -1 : key.lastIndexOf(':');
            if (sep <= 0) continue;
            String path = key.substring(0, sep);
            String thumb = ImageResizer.url(collectionId, "vignettes", path);
            hashesByThumb.computeIfAbsent(thumb, k -> new HashSet<>()).add(key.substring(sep + 1));
            pathByThumb.put(thumb, path);
        }
        List<Map.Entry<String, UUID>> origins = new ArrayList<>();
        Set<String> paths = new LinkedHashSet<>();
        List<Long> photoIds = new ArrayList<>();
        Set<Long> speciesIds = new HashSet<>();
        for (List<String> chunk : chunks(new ArrayList<>(hashesByThumb.keySet()))) {
            List<Object[]> rows = em().createQuery("select p.id, p.thumbnail, p.hash, p.specie.id, ua.uploadId "
                    + "from Photo p left join p.uploadAction ua "
                    + "where p.collection.id = :c and p.thumbnail in :t", Object[].class)
                .setParameter("c", collectionId).setParameter("t", chunk)
                .getResultList();
            for (Object[] r : rows) {
                String thumb = (String) r[1];
                String hash = (String) r[2];
                if (!hashesByThumb.get(thumb).contains(hash)) continue;
                photoIds.add((Long) r[0]);
                speciesIds.add((Long) r[3]);
                origins.add(new AbstractMap.SimpleEntry<>(hash, (UUID) r[4]));
                paths.add(pathByThumb.get(thumb));
            }
        }
        for (List<Long> chunk : chunks(photoIds)) {
            em().createQuery("delete from Photo p where p.id in :ids").setParameter("ids", chunk).executeUpdate();
        }
        deleteEmptySpecies(speciesIds);
        return new Deletion(origins, paths);
    }

    // ── Annulation ──────────────────────────────────────────────────

    /**
     * Rollback en base d'un upload annulé, en une transaction : supprime les photos
     * insérées par cet upload, puis les espèces devenues vides parmi les leurs et celles
     * créées pour lui (`createdSpecies`), et remet à zéro ses compteurs de modifications.
     * Les lignes antérieures (photos modifiées/renommées) n'ont pas été touchées :
     * les suppressions n'ont lieu qu'à la finalisation. Idempotent.
     */
    @Transactional
    public int rollbackRows(UUID uploadId, java.util.Collection<String> createdSpecies) {
        Set<Long> speciesIds = new HashSet<>(em().createQuery(
                "select distinct p.specie.id from Photo p where p.uploadAction.uploadId = :u", Long.class)
            .setParameter("u", uploadId).getResultList());
        int deleted = em().createQuery("delete from Photo p where p.uploadAction.uploadId = :u")
            .setParameter("u", uploadId).executeUpdate();
        speciesIds.addAll(speciesIds(createdSpecies).values());
        deleteEmptySpecies(speciesIds);
        UploadAction.update("imagesUploaded = 0, imagesChanged = 0, imagesDeleted = 0 where uploadId = ?1",
            uploadId);
        return deleted;
    }

    /** Supprime, parmi `ids`, les espèces sans plus aucune photo (requêtes groupées). */
    public static void deleteEmptySpecies(java.util.Collection<Long> ids) {
        for (List<Long> chunk : chunks(new ArrayList<>(ids))) {
            Species.getEntityManager().createQuery("delete from Species s where s.id in :ids "
                    + "and not exists (select 1 from Photo p where p.specie.id = s.id)")
                .setParameter("ids", chunk).executeUpdate();
        }
    }

    /** Chemins relatifs dont la vignette n'est plus référencée par aucune photo. */
    @Transactional
    public Set<String> unreferenced(Long collectionId, Set<String> paths) {
        Map<String, String> byThumb = new HashMap<>();
        paths.forEach(p -> byThumb.put(ImageResizer.url(collectionId, "vignettes", p), p));
        Set<String> result = new LinkedHashSet<>(paths);
        for (List<String> chunk : chunks(new ArrayList<>(byThumb.keySet()))) {
            em().createQuery("select distinct p.thumbnail from Photo p "
                    + "where p.collection.id = :c and p.thumbnail in :t", String.class)
                .setParameter("c", collectionId).setParameter("t", chunk)
                .getResultList()
                .forEach(t -> result.remove(byThumb.get(t)));
        }
        return result;
    }

    /** Compteur de suppressions : un renommage (compté « modifié ») n'est pas une suppression. */
    @Transactional
    public void applyDeletedCount(UUID uploadId, int requested) {
        UploadAction a = UploadAction.findById(uploadId);
        if (a == null) return;
        a.imagesDeleted = Math.max(a.imagesDeleted + requested - a.imagesChanged, 0);
    }

    /**
     * Si une photo a été supprimée puis ré-ajoutée avec le même hash dans la
     * même session d'upload, restaure son upload_action d'origine pour conserver
     * la lignée. Port de reassign_rename_origins().
     */
    @Transactional
    public void reassignRenameOrigins(UUID uploadId, List<Map.Entry<String, UUID>> deletedOrigins) {
        if (deletedOrigins == null || deletedOrigins.isEmpty()) return;
        Map<String, Deque<UUID>> hashToOrigins = new HashMap<>();
        for (var entry : deletedOrigins) {
            if (entry.getValue() != null && !entry.getValue().equals(uploadId)) {
                hashToOrigins.computeIfAbsent(entry.getKey(), k -> new ArrayDeque<>()).add(entry.getValue());
            }
        }
        for (var entry : hashToOrigins.entrySet()) {
            Deque<UUID> origins = entry.getValue();
            List<Photo> photos = Photo.list("uploadAction.uploadId = ?1 and hash = ?2", uploadId, entry.getKey());
            for (Photo photo : photos) {
                UUID origin = origins.pollFirst();
                if (origin == null) break;
                photo.uploadAction = UploadAction.findById(origin);
            }
        }
    }

    // ── utilitaires ─────────────────────────────────────────────────

    static List<UploadStatus.ImageError> parseErrors(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return List.of(JSON.readValue(json, UploadStatus.ImageError[].class));
        } catch (Exception e) {
            return List.of();
        }
    }

    private static String writeErrors(List<UploadStatus.ImageError> errors) {
        try {
            return JSON.writeValueAsString(errors.size() > MAX_ERRORS ? errors.subList(0, MAX_ERRORS) : errors);
        } catch (Exception e) {
            return "[]";
        }
    }

    public static <T> List<List<T>> chunks(List<T> items) {
        List<List<T>> chunks = new ArrayList<>();
        for (int i = 0; i < items.size(); i += CHUNK) {
            chunks.add(items.subList(i, Math.min(i + CHUNK, items.size())));
        }
        return chunks;
    }

    private static EntityManager em() {
        return Photo.getEntityManager();
    }
}
