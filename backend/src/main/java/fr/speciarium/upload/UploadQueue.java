package fr.speciarium.upload;

import com.fasterxml.jackson.databind.ObjectMapper;
import fr.speciarium.collection.CollectionCleaner;
import fr.speciarium.model.UploadAction;
import fr.speciarium.websocket.ProgressSocket;
import io.quarkus.runtime.ShutdownEvent;
import io.quarkus.runtime.StartupEvent;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.inject.Inject;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;

/**
 * File de traitement asynchrone des uploads.
 *
 * Staging persistant `${media}/staging/{uploadId}/` : `{clé}.bin` (fichier reçu) +
 * `{clé}.json` (métadonnées), `finalize.json` (suppressions demandées). Une image =
 * une transaction ; ses fichiers ne rejoignent la médiathèque qu'après le commit.
 * La finalisation (suppressions, nettoyage, `done`) attend que la file de l'upload
 * soit vide. Au démarrage, les uploads `running`/`finalizing` sont repris.
 *
 * Annulation (avant finalisation) : le staging sert aussi de journal — `backup/` (fichiers
 * existants copiés avant d'être écrasés), `created/` (marqueurs des fichiers absents),
 * `species.txt` (espèces créées). Le rollback supprime les lignes de l'upload, rejoue le
 * journal puis supprime le staging ; `cancelling` est repris au démarrage.
 */
@ApplicationScoped
public class UploadQueue {

    private static final Logger LOG = Logger.getLogger(UploadQueue.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    static final String FINALIZE_FILE = "finalize.json";
    static final String SPECIES_JOURNAL = "species.txt";

    @ConfigProperty(name = "speciarium.media.root")
    String mediaRoot;

    @ConfigProperty(name = "speciarium.upload.workers", defaultValue = "3")
    int workers;

    @Inject UploadService service;
    @Inject PhotoMetadataExtractor metadata;
    @Inject ContinentLookup continents;
    @Inject ImageResizer resizer;
    @Inject TaxonomyService taxonomy;
    @Inject ProgressSocket progress;
    @Inject CollectionCleaner cleaner;
    @Inject UploadLeader leader;

    @ConfigProperty(name = "speciarium.upload.shutdown-grace-seconds", defaultValue = "15")
    int shutdownGraceSeconds;

    /** Arrêt en cours : les tâches encore en file sont laissées au staging (reprises par le leader suivant). */
    private volatile boolean stopping;

    private ExecutorService pool;
    private final Map<UUID, AtomicInteger> pending = new ConcurrentHashMap<>();
    private final Set<UUID> finalizing = ConcurrentHashMap.newKeySet();
    /** Tâches de l'upload en cours d'exécution (pas seulement en file). */
    private final Map<UUID, AtomicInteger> active = new ConcurrentHashMap<>();
    /** Uploads annulés : leurs tâches encore en file sont ignorées. */
    private final Set<UUID> cancelled = ConcurrentHashMap.newKeySet();
    private final Set<UUID> rollingBack = ConcurrentHashMap.newKeySet();
    /** Finalisation en cours d'application (suppressions…) : point de non-retour de l'annulation. */
    private final Set<UUID> applying = ConcurrentHashMap.newKeySet();
    private final Map<UUID, Object> locks = new ConcurrentHashMap<>();

    /** Résultat d'une demande d'annulation. */
    public enum CancelResult { ACCEPTED, FINALIZING, FINISHED }

    /** Hook de test : appelé entre le commit de la ligne et l'écriture des fichiers. */
    static volatile java.util.function.BiConsumer<UUID, String> afterPersistHook;
    /** Hook de test : appelé au début de l'application de la finalisation. */
    static volatile java.util.function.Consumer<UUID> beforeApplyHook;

    /** Image en file : clé de staging (sha256 de `chemin:hash`) et métadonnées. */
    public record StagedItem(String key, UploadService.ImageMeta meta) {}

    private record Sidecar(Long collectionId, UploadService.ImageMeta meta) {}

    private record FinalizeRequest(List<String> imageToDelete) {}

    void onStart(@Observes StartupEvent event) {
        executor();
        // Reprise du staging seulement une fois leader (déploiement progressif : l'ancienne
        // instance peut encore traiter la file quelques secondes).
        leader.start(() -> {
            try {
                resumePending();
            } catch (Exception e) {
                LOG.errorf(e, "Reprise des uploads impossible");
            }
        });
    }

    /**
     * Arrêt propre : les tâches en file sont abandonnées (elles restent en staging), celles
     * en cours ont {@code shutdownGraceSeconds} pour finir, puis le verrou de leader est
     * libéré pour que la nouvelle instance reprenne.
     */
    void onStop(@Observes ShutdownEvent event) {
        stopping = true;
        if (pool != null) {
            pool.shutdown();
            try {
                if (!pool.awaitTermination(shutdownGraceSeconds, TimeUnit.SECONDS)) {
                    LOG.warn("Tâches d'upload encore en cours à l'arrêt : reprises par la prochaine instance");
                    pool.shutdownNow();
                    pool.awaitTermination(5, TimeUnit.SECONDS);
                }
            } catch (InterruptedException e) {
                pool.shutdownNow();
                Thread.currentThread().interrupt();
            }
        }
        leader.release();
    }

    /** Cette instance accepte-t-elle de nouvelles images (leader, pas en arrêt) ? */
    public boolean accepting() {
        return leader.isLeader() && !stopping;
    }

    private synchronized ExecutorService executor() {
        if (pool == null) {
            pool = Executors.newFixedThreadPool(Math.max(1, workers), TaxonomyService.daemon("upload-worker"));
        }
        return pool;
    }

    // ── staging ─────────────────────────────────────────────────────

    public Path stagingDir(UUID uploadId) {
        return Paths.get(mediaRoot, "staging", uploadId.toString());
    }

    public static String stagingKey(String filepath, String hash) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                .digest((filepath + ":" + hash).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest).substring(0, 40);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public boolean isStaged(UUID uploadId, String key) {
        return Files.exists(stagingDir(uploadId).resolve(key + ".json"));
    }

    /** Déplace le fichier reçu dans le staging ; le `.json` est écrit en dernier (= complet). */
    public StagedItem stage(UUID uploadId, Long collectionId, Path uploaded, UploadService.ImageMeta meta)
            throws IOException {
        String key = stagingKey(meta.filepath(), meta.hash());
        Path dir = stagingDir(uploadId);
        Files.createDirectories(dir);
        ImageResizer.move(uploaded, dir.resolve(key + ".bin"));
        Path json = dir.resolve(key + ".json");
        Path tmp = dir.resolve(key + ".json.tmp");
        JSON.writeValue(tmp.toFile(), new Sidecar(collectionId, meta));
        ImageResizer.move(tmp, json);
        return new StagedItem(key, meta);
    }

    public void writeFinalizeRequest(UUID uploadId, List<String> imageToDelete) throws IOException {
        Path dir = stagingDir(uploadId);
        Files.createDirectories(dir);
        Path tmp = dir.resolve(FINALIZE_FILE + ".tmp");
        JSON.writeValue(tmp.toFile(), new FinalizeRequest(imageToDelete == null ? List.of() : imageToDelete));
        ImageResizer.move(tmp, dir.resolve(FINALIZE_FILE));
    }

    private List<String> readFinalizeRequest(UUID uploadId) {
        Path file = stagingDir(uploadId).resolve(FINALIZE_FILE);
        if (!Files.exists(file)) return List.of();
        try {
            FinalizeRequest request = JSON.readValue(file.toFile(), FinalizeRequest.class);
            return request.imageToDelete() == null ? List.of() : request.imageToDelete();
        } catch (IOException e) {
            LOG.errorf(e, "finalize.json illisible pour %s", uploadId);
            return List.of();
        }
    }

    /** Journalise une espèce sur le point d'être créée par cet upload (rollback). */
    synchronized void journalSpecies(UUID uploadId, String latinName) {
        try {
            Path dir = stagingDir(uploadId);
            Files.createDirectories(dir);
            Files.writeString(dir.resolve(SPECIES_JOURNAL), latinName + "\n", StandardCharsets.UTF_8,
                java.nio.file.StandardOpenOption.CREATE, java.nio.file.StandardOpenOption.APPEND);
        } catch (IOException e) {
            LOG.warnf("Journal d'espèces non écrit (%s) : %s", uploadId, e.getMessage());
        }
    }

    private List<String> readSpeciesJournal(UUID uploadId) throws IOException {
        Path file = stagingDir(uploadId).resolve(SPECIES_JOURNAL);
        if (!Files.exists(file)) return List.of();
        return Files.readAllLines(file, StandardCharsets.UTF_8).stream().filter(l -> !l.isBlank()).distinct().toList();
    }

    // ── verrou par upload ───────────────────────────────────────────

    /**
     * Sérialise, pour un upload, réception de lot / finalisation / annulation :
     * un lot ne peut pas être mis en file après une annulation.
     */
    public <T> T withLock(UUID uploadId, java.util.function.Supplier<T> action) {
        synchronized (locks.computeIfAbsent(uploadId, k -> new Object())) {
            return action.get();
        }
    }

    // ── file ────────────────────────────────────────────────────────

    public int pending(UUID uploadId) {
        AtomicInteger n = pending.get(uploadId);
        return n == null ? 0 : n.get();
    }

    /**
     * Met un lot en file : les espèces inconnues du lot sont d'abord résolues
     * (en parallèle, hors transaction), puis chaque image est traitée.
     */
    public void submit(UUID uploadId, Long collectionId, List<StagedItem> items) {
        if (items.isEmpty()) return;
        pending.computeIfAbsent(uploadId, k -> new AtomicInteger()).addAndGet(items.size());
        executor().submit(() -> {
            AtomicInteger running = active(uploadId);
            try {
                if (!cancelled.contains(uploadId)) prepareSpecies(uploadId, items);
            } catch (Exception e) {
                LOG.warnf(e, "Pré-résolution des espèces impossible (upload %s)", uploadId);
            } finally {
                running.decrementAndGet();
            }
            for (StagedItem item : items) executor().submit(() -> processItem(uploadId, collectionId, item));
        });
    }

    /** Compte une tâche en cours AVANT qu'elle ne lise le drapeau d'annulation. */
    private AtomicInteger active(UUID uploadId) {
        AtomicInteger n = active.computeIfAbsent(uploadId, k -> new AtomicInteger());
        n.incrementAndGet();
        return n;
    }

    public boolean isCancelled(UUID uploadId) {
        return cancelled.contains(uploadId);
    }

    /** Crée les espèces distinctes inconnues du lot (taxonomie en parallèle). */
    void prepareSpecies(UUID uploadId, List<StagedItem> items) {
        Set<String> names = new LinkedHashSet<>();
        for (StagedItem item : items) {
            try {
                names.add(metadata.extractLatin(item.meta().filepath()).latinName());
            } catch (IllegalArgumentException ignored) {
                // nom invalide : l'image échouera avec son propre message
            }
        }
        names.removeAll(service.speciesIds(names).keySet());
        if (names.isEmpty()) return;
        Map<String, TaxonomyService.Taxonomy> resolved = taxonomy.resolveAll(names);
        for (String name : names) {
            try {
                service.findOrCreateSpecies(name, () -> resolved.getOrDefault(name, TaxonomyService.empty(name)),
                    n -> journalSpecies(uploadId, n));
            } catch (Exception e) {
                LOG.warnf("Création de l'espèce %s impossible : %s", name, e.getMessage());
            }
        }
    }

    void processItem(UUID uploadId, Long collectionId, StagedItem item) {
        if (stopping) return; // reste en staging : repris par le prochain leader
        Path dir = stagingDir(uploadId);
        Path bin = dir.resolve(item.key() + ".bin");
        String path = item.meta().filepath();
        AtomicInteger running = active(uploadId);
        if (cancelled.contains(uploadId)) {
            // annulé : rien à traiter, le rollback supprime le staging
            running.decrementAndGet();
            AtomicInteger n = pending.get(uploadId);
            if (n != null) n.decrementAndGet();
            return;
        }
        try {
            process(uploadId, collectionId, item.meta(), bin, dir.resolve("tmp"));
        } catch (Exception e) {
            String message = message(e);
            LOG.warnf("Échec de l'image %s (upload %s) : %s", path, uploadId, message);
            try {
                service.recordFailure(uploadId, path, message);
            } catch (Exception inner) {
                LOG.errorf(inner, "Impossible d'enregistrer l'échec de %s", path);
            }
        } finally {
            deleteQuietly(bin);
            deleteQuietly(dir.resolve(item.key() + ".json"));
            running.decrementAndGet();
            AtomicInteger n = pending.get(uploadId);
            int left = n == null ? 0 : n.decrementAndGet();
            pushStatus(uploadId);
            if (left <= 0) maybeFinalize(uploadId);
        }
    }

    private void process(UUID uploadId, Long collectionId, UploadService.ImageMeta meta, Path bin, Path tmpDir)
            throws Exception {
        String path = meta.filepath();
        String hash = meta.hash() != null && !meta.hash().isBlank() ? meta.hash() : null;
        if (!Files.exists(bin)) {
            // reprise après un crash entre le commit et le ménage du staging
            if (hash != null && !service.existingKeys(collectionId,
                    List.of(ImageResizer.url(collectionId, "vignettes", path))).isEmpty()) return;
            throw new IOException("Fichier reçu introuvable, renvoyez l'image");
        }
        if (hash == null) hash = metadata.sha256(bin.toFile());

        PhotoMetadataExtractor.Location location = metadata.extractLocation(path, continents);
        PhotoMetadataExtractor.LatinInfo latin = metadata.extractLatin(path);
        PhotoMetadataExtractor.Shot shot = metadata.extractShot(bin.toFile(), meta.datetime(),
            meta.latitude(), meta.longitude());
        String latinName = latin.latinName();
        Long speciesId = service.findOrCreateSpecies(latinName, () -> taxonomy.lookup(latinName),
            n -> journalSpecies(uploadId, n));

        ImageResizer.Prepared files = resizer.prepare(bin, collectionId, path, tmpDir);
        UploadService.Outcome outcome;
        try {
            outcome = service.persistPhoto(uploadId, collectionId, speciesId, new UploadService.NewPhoto(
                hash, location, latin.details(), shot.date(), shot.gps(), files.smallUrl(), files.thumbnailUrl()));
        } catch (RuntimeException e) {
            files.discard();
            throw e;
        }
        if (outcome == UploadService.Outcome.SKIPPED
                && Files.exists(files.thumb()) && Files.exists(files.small())) {
            files.discard();
            return;
        }
        // SKIPPED sans fichiers : reprise après un crash entre le commit et l'écriture → on les écrit
        var hook = afterPersistHook;
        if (hook != null) hook.accept(uploadId, path);
        try {
            // non destructif avant la finalisation : l'existant est journalisé avant d'être écrasé
            resizer.protect(stagingDir(uploadId), collectionId, path);
        } catch (IOException e) {
            files.discard();
            LOG.errorf(e, "Journal d'annulation non écrit pour %s : fichiers non remplacés", path);
            return;
        }
        try {
            files.commit();
        } catch (IOException e) {
            // ligne commitée : on ne la compte pas en échec ; le nettoyage de collection rattrapera
            LOG.errorf(e, "Fichiers de %s non déplacés après commit", path);
        }
        LOG.debugf("Image traitée : %s (%s)", path, outcome);
    }

    // ── finalisation ────────────────────────────────────────────────

    /** Lance la finalisation si l'upload est `finalizing` et que sa file est vide. */
    public void maybeFinalize(UUID uploadId) {
        if (pending(uploadId) > 0) return;
        Optional<UploadStatus> status = service.status(uploadId);
        if (status.isEmpty() || !UploadAction.STATUS_FINALIZING.equals(status.get().status())) return;
        if (!finalizing.add(uploadId)) return;
        try {
            executor().submit(() -> {
                try {
                    finalizeNow(uploadId);
                } finally {
                    finalizing.remove(uploadId);
                }
            });
        } catch (RuntimeException e) {
            finalizing.remove(uploadId);
            throw e;
        }
    }

    void finalizeNow(UUID uploadId) {
        // sous verrou : une annulation ne peut plus passer une fois l'application commencée
        boolean go = withLock(uploadId, () -> service.status(uploadId)
            .map(st -> UploadAction.STATUS_FINALIZING.equals(st.status()))
            .orElse(false) && applying.add(uploadId));
        if (!go) return;
        try {
            var hook = beforeApplyHook;
            if (hook != null) hook.accept(uploadId);
            Long collectionId = service.collectionOf(uploadId);
            List<String> toDelete = readFinalizeRequest(uploadId);

            UploadService.Deletion deletion = service.deleteRows(toDelete, collectionId);
            // après commit, et seulement si plus aucune ligne ne pointe sur le fichier
            // (une photo modifiée garde son chemin avec un nouveau hash)
            for (String path : service.unreferenced(collectionId, deletion.paths())) {
                resizer.deleteFor(collectionId, path);
            }
            if (!toDelete.isEmpty()) {
                LOG.infof("Suppressions (upload %s) : %d demandées, %d lignes", uploadId, toDelete.size(),
                    deletion.origins().size());
            }
            service.applyDeletedCount(uploadId, toDelete.size());
            service.reassignRenameOrigins(uploadId, deletion.origins());
            cleaner.clean(collectionId);
            service.setStatus(uploadId, UploadAction.STATUS_DONE);
            deleteTree(stagingDir(uploadId));
            pending.remove(uploadId);
            LOG.infof("Upload %s terminé", uploadId);
        } catch (Exception e) {
            LOG.errorf(e, "Finalisation de l'upload %s en échec", uploadId);
            try {
                service.fail(uploadId, "Finalisation impossible : " + message(e));
            } catch (Exception inner) {
                LOG.errorf(inner, "Statut failed non enregistré pour %s", uploadId);
            }
        } finally {
            applying.remove(uploadId);
        }
        pushStatus(uploadId);
    }

    // ── annulation ──────────────────────────────────────────────────

    /**
     * Annule un upload `running`, ou `finalizing` tant que l'application de la finalisation
     * (suppressions) n'a pas commencé : statut `cancelling`, tâches en file ignorées, puis
     * rollback asynchrone (après la fin des tâches en cours) → `cancelled`.
     * Idempotent sur `cancelling`/`cancelled`. À appeler sous {@link #withLock}.
     */
    public CancelResult requestCancel(UUID uploadId) {
        for (int attempt = 0; attempt < 3; attempt++) {
            String status = service.status(uploadId).map(UploadStatus::status).orElse(null);
            if (status == null) return CancelResult.FINISHED;
            switch (status) {
                case UploadAction.STATUS_CANCELLED -> { return CancelResult.ACCEPTED; }
                case UploadAction.STATUS_CANCELLING -> {
                    scheduleRollback(uploadId);
                    return CancelResult.ACCEPTED;
                }
                case UploadAction.STATUS_RUNNING, UploadAction.STATUS_FINALIZING -> {
                    if (applying.contains(uploadId)) return CancelResult.FINALIZING;
                    if (service.transition(uploadId, status, UploadAction.STATUS_CANCELLING)) {
                        LOG.infof("Annulation de l'upload %s demandée", uploadId);
                        scheduleRollback(uploadId);
                        return CancelResult.ACCEPTED;
                    }
                }
                default -> { return CancelResult.FINISHED; }
            }
        }
        return CancelResult.FINISHED;
    }

    private void scheduleRollback(UUID uploadId) {
        cancelled.add(uploadId);
        if (!rollingBack.add(uploadId)) return;
        try {
            executor().submit(() -> {
                try {
                    rollbackNow(uploadId);
                } finally {
                    rollingBack.remove(uploadId);
                }
            });
        } catch (RuntimeException e) {
            rollingBack.remove(uploadId);
            throw e;
        }
    }

    /**
     * Rollback : attend la fin des tâches en cours (elles sont annulées avec le reste),
     * supprime les lignes et espèces créées, rejoue le journal de fichiers, supprime le
     * staging, puis passe à `cancelled`. Rejouable après un arrêt (statut `cancelling`).
     */
    void rollbackNow(UUID uploadId) {
        try {
            AtomicInteger running = active.get(uploadId);
            while (running != null && running.get() > 0) TimeUnit.MILLISECONDS.sleep(20);
            Long collectionId = service.collectionOf(uploadId);
            if (collectionId == null) return;
            Path dir = stagingDir(uploadId);
            int rows = service.rollbackRows(uploadId, readSpeciesJournal(uploadId));
            resizer.restore(dir, collectionId);
            deleteTree(dir);
            if (Files.exists(dir)) throw new IOException("Staging non supprimé : " + dir);
            service.transition(uploadId, UploadAction.STATUS_CANCELLING, UploadAction.STATUS_CANCELLED);
            pending.remove(uploadId);
            active.remove(uploadId);
            LOG.infof("Upload %s annulé : %d photo(s) retirée(s), fichiers restaurés", uploadId, rows);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            // reste `cancelling` : rejoué à la prochaine demande ou au démarrage
            LOG.errorf(e, "Rollback de l'upload %s en échec", uploadId);
        }
        pushStatus(uploadId);
    }

    // ── reprise ─────────────────────────────────────────────────────

    /**
     * Au démarrage : reprend les rollbacks interrompus (`cancelling`), supprime les
     * stagings restants d'uploads `cancelled`, puis remet en file les images en staging
     * des uploads `running`/`finalizing`.
     */
    public void resumePending() {
        for (UUID uploadId : service.withStatus(UploadAction.STATUS_CANCELLING)) {
            LOG.infof("Reprise du rollback de l'upload %s", uploadId);
            scheduleRollback(uploadId);
        }
        cleanCancelledStaging();
        resumeUnfinished();
    }

    void cleanCancelledStaging() {
        Path root = Paths.get(mediaRoot, "staging");
        if (!Files.isDirectory(root)) return;
        List<Path> dirs;
        try (Stream<Path> list = Files.list(root)) {
            dirs = list.filter(Files::isDirectory).toList();
        } catch (IOException e) {
            LOG.warnf(e, "Staging illisible : %s", root);
            return;
        }
        for (Path dir : dirs) {
            UUID uploadId;
            try {
                uploadId = UUID.fromString(dir.getFileName().toString());
            } catch (IllegalArgumentException e) {
                continue;
            }
            if (service.status(uploadId).map(st -> UploadAction.STATUS_CANCELLED.equals(st.status())).orElse(false)) {
                cancelled.add(uploadId);
                deleteTree(dir);
                LOG.infof("Staging de l'upload annulé %s supprimé", uploadId);
            }
        }
    }

    private void resumeUnfinished() {
        for (UUID uploadId : service.unfinished()) {
            Long collectionId = service.collectionOf(uploadId);
            Path dir = stagingDir(uploadId);
            List<StagedItem> items = new ArrayList<>();
            if (Files.isDirectory(dir)) {
                try (Stream<Path> files = Files.list(dir)) {
                    for (Path json : files.filter(p -> p.getFileName().toString().endsWith(".json")
                            && !p.getFileName().toString().equals(FINALIZE_FILE)).toList()) {
                        String name = json.getFileName().toString();
                        try {
                            Sidecar sidecar = JSON.readValue(json.toFile(), Sidecar.class);
                            items.add(new StagedItem(name.substring(0, name.length() - 5), sidecar.meta()));
                        } catch (IOException e) {
                            LOG.warnf("Métadonnées de staging illisibles : %s", json);
                        }
                    }
                } catch (IOException e) {
                    LOG.warnf(e, "Staging illisible : %s", dir);
                }
            }
            LOG.infof("Reprise de l'upload %s : %d image(s) en file", uploadId, items.size());
            if (items.isEmpty()) maybeFinalize(uploadId);
            else submit(uploadId, collectionId, items);
        }
    }

    // ── progression ─────────────────────────────────────────────────

    public void pushStatus(UUID uploadId) {
        try {
            service.status(uploadId).ifPresent(progress::sendStatus);
        } catch (Exception e) {
            LOG.debugf("Statut non envoyé pour %s : %s", uploadId, e.getMessage());
        }
    }

    /** Attend que la file soit vide (tests). */
    public boolean awaitIdle(UUID uploadId, long timeoutMs) throws InterruptedException {
        long end = System.currentTimeMillis() + timeoutMs;
        while (System.currentTimeMillis() < end) {
            if (pending(uploadId) == 0 && !finalizing.contains(uploadId)) return true;
            TimeUnit.MILLISECONDS.sleep(20);
        }
        return false;
    }

    private static String message(Exception e) {
        return e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
    }

    private static void deleteQuietly(Path p) {
        try {
            Files.deleteIfExists(p);
        } catch (IOException ignored) {
            // nettoyé avec le dossier de staging à la finalisation
        }
    }

    private static void deleteTree(Path root) {
        if (!Files.exists(root)) return;
        try (Stream<Path> walk = Files.walk(root)) {
            walk.sorted(Comparator.reverseOrder()).forEach(UploadQueue::deleteQuietly);
        } catch (IOException e) {
            LOG.warnf("Staging %s non supprimé", root);
        }
    }
}
