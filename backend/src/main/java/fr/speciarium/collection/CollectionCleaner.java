package fr.speciarium.collection;

import fr.speciarium.model.Photo;
import fr.speciarium.upload.UploadService;
import io.quarkus.narayana.jta.QuarkusTransaction;
import jakarta.persistence.EntityManager;
import jakarta.enterprise.context.ApplicationScoped;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Réconcilie fichiers et base pour une collection, et gère son dossier média. */
@ApplicationScoped
public class CollectionCleaner {

    private static final Logger LOG = Logger.getLogger(CollectionCleaner.class);

    @ConfigProperty(name = "speciarium.media.root")
    String mediaRoot;

    public record Result(int photoRowDelete, int fileDelete) {}

    /**
     * Réconcilie fichiers et base : lignes et espèces supprimées en requêtes groupées
     * (une transaction), fichiers supprimés après le commit.
     */
    public Result clean(Long collectionId) {
        Path thumbs = dir(collectionId, "vignettes");
        Path smalls = dir(collectionId, "small");
        CleanPlan plan = QuarkusTransaction.requiringNew().call(() -> {
            CleanPlan computed = CleanPlan.compute(list(thumbs), list(smalls), photoPaths(collectionId));
            deleteRows(collectionId, computed.allPaths());
            return computed;
        });
        for (String path : plan.allPaths()) {
            deleteQuietly(thumbs.resolve(path));
            deleteQuietly(smalls.resolve(path));
        }
        LOG.infof("Nettoyage collection %d : %d lignes, %d fichiers", collectionId,
            plan.rowsToDelete().size(), plan.filesToDelete().size());
        return new Result(plan.rowsToDelete().size(), plan.filesToDelete().size());
    }

    private Set<String> photoPaths(Long collectionId) {
        String smallPrefix = url(collectionId, "small");
        return Photo.getEntityManager()
            .createQuery("select p.photo from Photo p where p.collection.id = :c", String.class)
            .setParameter("c", collectionId)
            .getResultStream()
            .filter(p -> p != null && p.startsWith(smallPrefix))
            .map(p -> p.substring(smallPrefix.length()))
            .collect(Collectors.toCollection(TreeSet::new));
    }

    private void deleteRows(Long collectionId, Set<String> paths) {
        if (paths.isEmpty()) return;
        EntityManager em = Photo.getEntityManager();
        String prefix = url(collectionId, "vignettes");
        List<String> thumbnails = paths.stream().map(p -> prefix + p).toList();
        Set<Long> species = new HashSet<>();
        for (List<String> chunk : UploadService.chunks(thumbnails)) {
            species.addAll(em.createQuery("select distinct p.specie.id from Photo p "
                    + "where p.collection.id = :c and p.thumbnail in :t", Long.class)
                .setParameter("c", collectionId).setParameter("t", chunk).getResultList());
            em.createQuery("delete from Photo p where p.collection.id = :c and p.thumbnail in :t")
                .setParameter("c", collectionId).setParameter("t", chunk).executeUpdate();
        }
        UploadService.deleteEmptySpecies(species);
    }

    /** Supprime tout le dossier média d'une collection. */
    public void deleteMedia(Long collectionId) {
        Path root = Paths.get(mediaRoot, "main", "images", collectionId.toString());
        if (!Files.exists(root)) return;
        try (Stream<Path> walk = Files.walk(root)) {
            walk.sorted(Comparator.reverseOrder()).forEach(CollectionCleaner::deleteQuietly);
        } catch (IOException e) {
            LOG.warnf(e, "Suppression du dossier %s incomplète", root);
        }
    }

    public Path dir(Long collectionId, String size) {
        return Paths.get(mediaRoot, "main", "images", collectionId.toString(), size);
    }

    static String url(Long collectionId, String size) {
        return "/media/main/images/" + collectionId + "/" + size + "/";
    }

    static Set<String> list(Path dir) {
        if (!Files.isDirectory(dir)) return new TreeSet<>();
        try (Stream<Path> walk = Files.walk(dir)) {
            return walk.filter(Files::isRegularFile)
                .map(p -> dir.relativize(p).toString().replace('\\', '/'))
                .collect(Collectors.toCollection(TreeSet::new));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void deleteQuietly(Path p) {
        try {
            Files.deleteIfExists(p);
        } catch (IOException e) {
            LOG.warnf("Impossible de supprimer %s", p);
        }
    }
}
