package fr.speciarium.upload;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;

import static org.junit.jupiter.api.Assertions.*;

public class ImageResizerTest {

    /** WebP sans perte 1×1 px. */
    public static final byte[] WEBP = Base64.getDecoder().decode("UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==");

    @TempDir Path base;

    @Test
    void chemin_relatif_valide_reste_sous_la_racine() {
        Path p = ImageResizer.resolveSafe(base, "France/Bretagne/Erithacus rubecula 1.jpg");
        assertTrue(p.startsWith(base.toAbsolutePath().normalize()));
        assertTrue(p.endsWith("Erithacus rubecula 1.jpg"));
    }

    @Test
    void chemins_hors_racine_refuses() {
        for (String bad : new String[]{"../x.jpg", "France/../../x.jpg", "/etc/passwd", "a/./b.jpg",
                "..\\x.jpg", "", " ", "France/\0.jpg"}) {
            assertThrows(UnsafePathException.class, () -> ImageResizer.resolveSafe(base, bad), bad);
        }
        assertThrows(UnsafePathException.class, () -> ImageResizer.resolveSafe(base, null));
    }

    @Test
    void suppression_hors_racine_ignoree() throws Exception {
        ImageResizer resizer = new ImageResizer();
        resizer.mediaRoot = base.resolve("media").toString();
        Path victim = base.resolve("victime.txt");
        Files.writeString(victim, "x");
        resizer.deleteFor(1L, "../../../../victime.txt");
        assertTrue(Files.exists(victim));
    }

    @Test
    void lecteur_webp_enregistre_et_image_lue() throws Exception {
        ImageIO.scanForPlugins();
        assertTrue(ImageIO.getImageReadersBySuffix("webp").hasNext());
        BufferedImage img = ImageIO.read(new ByteArrayInputStream(WEBP));
        assertNotNull(img);
        assertEquals(1, img.getWidth());
    }

    @Test
    void vignette_webp_encodee_en_png_et_small_garde_tel_quel() throws Exception {
        ImageResizer resizer = new ImageResizer();
        resizer.mediaRoot = base.resolve("media").toString();
        Path source = base.resolve("recu.bin");
        Files.write(source, WEBP);

        ImageResizer.Prepared files = resizer.prepare(source, 7L, "France/Bos taurus 1.webp", base.resolve("tmp"));
        assertFalse(Files.exists(files.thumb()), "rien en place avant le commit");
        files.commit();

        assertArrayEquals(WEBP, Files.readAllBytes(files.small()));
        assertNotNull(ImageIO.read(files.thumb().toFile()));
        assertEquals("/media/main/images/7/vignettes/France/Bos taurus 1.webp", files.thumbnailUrl());
        assertEquals("png", ImageResizer.writableFormat("a.webp"));
        assertEquals("jpg", ImageResizer.writableFormat("a.JPEG"));
    }

    @Test
    void image_illisible() throws Exception {
        ImageResizer resizer = new ImageResizer();
        resizer.mediaRoot = base.resolve("media").toString();
        Path source = base.resolve("recu.bin");
        Files.writeString(source, "pas une image");
        var e = assertThrows(java.io.IOException.class,
            () -> resizer.prepare(source, 7L, "France/Bos taurus 1.jpg", base.resolve("tmp")));
        assertEquals("Image illisible", e.getMessage());
    }
}
