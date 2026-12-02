package fr.speciarium.collection;

import fr.speciarium.model.Photo;
import fr.speciarium.model.Species;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Comparator;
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

    @Transactional
    public Result clean(Long collectionId) {
        Path thumbs = dir(collectionId, "vignettes");
        Path smalls = dir(collectionId, "small");
        String smallPrefix = url(collectionId, "small");
        Set<String> db = Photo.<Photo>list("collection.id", collectionId).stream()
            .map(p -> p.photo)
            .filter(p -> p != null && p.startsWith(smallPrefix))
            .map(p -> p.substring(smallPrefix.length()))
            .collect(Collectors.toCollection(TreeSet::new));

        CleanPlan plan = CleanPlan.compute(list(thumbs), list(smalls), db);
        for (String path : plan.allPaths()) {
            List<Photo> photos = Photo.list("collection.id = ?1 and thumbnail = ?2",
                collectionId, url(collectionId, "vignettes") + path);
            Set<Long> species = photos.stream().map(p -> p.specie.id).collect(Collectors.toSet());
            photos.forEach(Photo::delete);
            Photo.flush();
            species.stream().filter(id -> Photo.count("specie.id", id) == 0).forEach(id -> Species.deleteById(id));
            deleteQuietly(thumbs.resolve(path));
            deleteQuietly(smalls.resolve(path));
        }
        LOG.infof("Nettoyage collection %d : %d lignes, %d fichiers", collectionId,
            plan.rowsToDelete().size(), plan.filesToDelete().size());
        return new Result(plan.rowsToDelete().size(), plan.filesToDelete().size());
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
