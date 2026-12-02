package fr.speciarium.upload;

import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import net.coobird.thumbnailator.Thumbnails;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.UUID;

/**
 * Fichiers d'une photo : le fichier reçu (déjà réduit à 1000px par le client) devient
 * la variante « small » telle quelle ; seule la vignette 300px est générée ici.
 *
 * Les écritures passent par des fichiers temporaires ({@link Prepared}) : ils ne
 * rejoignent leur place définitive qu'après le commit de la ligne en base.
 */
@ApplicationScoped
public class ImageResizer {

    private static final Logger LOG = Logger.getLogger(ImageResizer.class);
    public static final int THUMB_SIZE = 300;

    @ConfigProperty(name = "speciarium.media.root")
    String mediaRoot;

    @PostConstruct
    void registerPlugins() {
        // TwelveMonkeys (webp) : enregistre les plugins visibles du classloader applicatif.
        ImageIO.scanForPlugins();
    }

    /**
     * Valide un chemin relatif client (`Pays/Région/fichier.jpg`) : ni absolu,
     * ni `..`, et sa résolution reste sous `base`.
     */
    public static Path resolveSafe(Path base, String relativePath) {
        if (relativePath == null || relativePath.isBlank() || relativePath.indexOf('\0') >= 0
            || relativePath.startsWith("/") || relativePath.startsWith("\\")) {
            throw new UnsafePathException(String.valueOf(relativePath));
        }
        for (String segment : relativePath.split("[/\\\\]")) {
            if (segment.equals("..") || segment.equals(".")) throw new UnsafePathException(relativePath);
        }
        Path root = base.toAbsolutePath().normalize();
        Path target = root.resolve(relativePath).normalize();
        if (!target.startsWith(root) || target.equals(root)) throw new UnsafePathException(relativePath);
        return target;
    }

    /** Vérifie un chemin relatif sans rien écrire (lève {@link UnsafePathException}). */
    public void checkRelative(Long collectionId, String relativePath) {
        resolveSafe(dir(collectionId, "vignettes"), relativePath);
    }

    public Path dir(Long collectionId, String size) {
        return Paths.get(mediaRoot, "main", "images", collectionId.toString(), size);
    }

    public static String url(Long collectionId, String size, String relativePath) {
        return "/media/main/images/" + collectionId + "/" + size + "/" + relativePath;
    }

    /**
     * Génère la vignette dans `tmpDir` ; `source` (le fichier reçu) sera déplacé
     * tel quel en « small » au {@link Prepared#commit()}.
     */
    public Prepared prepare(Path source, Long collectionId, String relativePath, Path tmpDir) throws IOException {
        Path thumb = resolveSafe(dir(collectionId, "vignettes"), relativePath);
        Path small = resolveSafe(dir(collectionId, "small"), relativePath);

        BufferedImage img;
        try {
            img = ImageIO.read(source.toFile());
        } catch (Exception e) {
            img = null;
        }
        if (img == null) throw new IOException("Image illisible");

        Files.createDirectories(tmpDir);
        Path tmpThumb = tmpDir.resolve("thumb-" + UUID.randomUUID());
        try (OutputStream out = Files.newOutputStream(tmpThumb)) {
            Thumbnails.of(img).size(THUMB_SIZE, THUMB_SIZE * 10)
                .outputFormat(writableFormat(relativePath))
                .toOutputStream(out);
        } catch (IOException | RuntimeException e) {
            Files.deleteIfExists(tmpThumb);
            throw new IOException("Image illisible", e);
        }
        return new Prepared(source, tmpThumb, small, thumb,
            url(collectionId, "vignettes", relativePath), url(collectionId, "small", relativePath));
    }

    /**
     * Format d'écriture d'après l'extension. ImageIO ne sait pas écrire le webp
     * (TwelveMonkeys est en lecture seule) : la vignette est alors encodée en PNG,
     * sous le même nom (les navigateurs détectent le contenu).
     */
    static String writableFormat(String relativePath) {
        String name = relativePath.toLowerCase(Locale.ROOT);
        String ext = name.substring(name.lastIndexOf('.') + 1);
        if (ext.equals("jpeg")) ext = "jpg";
        return ImageIO.getImageWritersBySuffix(ext).hasNext() ? ext : "png";
    }

    /** Supprime les deux fichiers d'une photo ; chemin hors racine ignoré. */
    public void deleteFor(Long collectionId, String relativePath) {
        for (String size : new String[]{"vignettes", "small"}) {
            try {
                Files.deleteIfExists(resolveSafe(dir(collectionId, size), relativePath));
            } catch (UnsafePathException e) {
                LOG.warnf("Suppression refusée (chemin invalide) : %s", relativePath);
                return;
            } catch (IOException e) {
                LOG.warnf("Impossible de supprimer %s/%s", size, relativePath);
            }
        }
    }

    // ── journal d'annulation ────────────────────────────────────────

    static final String[] SIZES = {"vignettes", "small"};

    /**
     * Rend l'écriture à venir de `relativePath` réversible, AVANT qu'elle n'écrase quoi
     * que ce soit : le fichier existant est copié dans `journal/backup/{taille}/…`, ou un
     * marqueur `journal/created/{taille}/…` note qu'il n'existait pas. Seul le premier
     * passage compte (l'état d'avant l'upload) : un second passage sur le même chemin ne
     * change rien au journal.
     */
    public void protect(Path journal, Long collectionId, String relativePath) throws IOException {
        for (String size : SIZES) {
            Path target = resolveSafe(dir(collectionId, size), relativePath);
            Path backup = resolveSafe(journal.resolve("backup").resolve(size), relativePath);
            Path marker = resolveSafe(journal.resolve("created").resolve(size), relativePath);
            if (Files.exists(backup) || Files.exists(marker)) continue;
            if (Files.exists(target)) {
                Files.createDirectories(backup.getParent());
                // copie (pas de trou visible côté site), rendue complète par un move atomique
                Path tmp = backup.resolveSibling(backup.getFileName() + ".tmp");
                Files.copy(target, tmp, StandardCopyOption.REPLACE_EXISTING);
                move(tmp, backup);
            } else {
                Files.createDirectories(marker.getParent());
                Files.createFile(marker);
            }
        }
    }

    /**
     * Rejoue le journal à l'envers : restaure les fichiers sauvegardés et supprime ceux
     * qui n'existaient pas (ainsi que les dossiers vidés). Idempotent.
     */
    public void restore(Path journal, Long collectionId) throws IOException {
        for (String size : SIZES) {
            Path base = dir(collectionId, size);
            Path backups = journal.resolve("backup").resolve(size);
            for (Path file : filesUnder(backups)) {
                if (file.getFileName().toString().endsWith(".tmp")) continue;
                Path target = resolveSafe(base, backups.relativize(file).toString());
                move(file, target);
            }
            Path created = journal.resolve("created").resolve(size);
            for (Path marker : filesUnder(created)) {
                Path target = resolveSafe(base, created.relativize(marker).toString());
                Files.deleteIfExists(target);
                pruneEmptyDirs(target.getParent(), base);
                Files.deleteIfExists(marker);
            }
        }
    }

    private static java.util.List<Path> filesUnder(Path root) throws IOException {
        if (!Files.isDirectory(root)) return java.util.List.of();
        try (java.util.stream.Stream<Path> walk = Files.walk(root)) {
            return walk.filter(Files::isRegularFile).toList();
        }
    }

    private static void pruneEmptyDirs(Path dir, Path stop) {
        Path root = stop.toAbsolutePath().normalize();
        for (Path d = dir.toAbsolutePath().normalize(); d != null && d.startsWith(root) && !d.equals(root);
             d = d.getParent()) {
            try {
                Files.delete(d); // échoue si non vide
            } catch (IOException e) {
                return;
            }
        }
    }

    static void move(Path from, Path to) throws IOException {
        Files.createDirectories(to.getParent());
        try {
            Files.move(from, to, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException e) {
            Files.move(from, to, StandardCopyOption.REPLACE_EXISTING);
        }
    }

    /** Fichiers prêts, en attente du commit. */
    public record Prepared(Path source, Path tmpThumb, Path small, Path thumb,
                           String thumbnailUrl, String smallUrl) {

        public void commit() throws IOException {
            move(tmpThumb, thumb);
            move(source, small);
        }

        public void discard() {
            try { Files.deleteIfExists(tmpThumb); } catch (IOException ignored) { }
        }
    }
}
