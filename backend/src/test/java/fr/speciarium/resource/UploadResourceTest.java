package fr.speciarium.resource;

import com.fasterxml.jackson.databind.ObjectMapper;
import fr.speciarium.collection.CollectionCleaner;
import fr.speciarium.model.AppUser;
import fr.speciarium.model.Photo;
import fr.speciarium.model.UploadAction;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.builder.MultiPartSpecBuilder;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.*;

/** Pipeline d'upload de bout en bout (multipart → base + fichiers). */
@QuarkusTest
class UploadResourceTest {

    private static final String PATH = "France/Provence/Vulpes vulpes (mâle) ID0001.jpg";
    private static final ObjectMapper JSON = new ObjectMapper();

    @Inject TestData data;
    @Inject CollectionCleaner cleaner;

    private static byte[] jpeg() throws Exception {
        BufferedImage img = new BufferedImage(40, 30, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", out);
        return out.toByteArray();
    }

    private static io.restassured.response.ValidatableResponse upload(
            String cookie, Long collectionId, UUID uploadId, String hash, List<String> toDelete) throws Exception {
        var meta = List.of(Map.of("filepath", PATH, "hash", hash, "datetime", "2026:05:14 10:00:00"));
        var req = given().cookie("speciarium_session", cookie)
            .multiPart("upload_id", uploadId.toString())
            .multiPart(new MultiPartSpecBuilder(JSON.writeValueAsString(meta))
                .controlName("metadata").charset("UTF-8").build())
            .multiPart("images", "photo.jpg", jpeg(), "image/jpeg");
        if (toDelete != null) {
            req = req.multiPart(new MultiPartSpecBuilder(JSON.writeValueAsString(toDelete))
                .controlName("imageToDelete").charset("UTF-8").build());
        }
        return req.post("/api/upload-images/" + collectionId).then();
    }

    @Test
    void upload_puis_remplacement_d_une_photo() throws Exception {
        // Espèce connue : pas d'appel réseau à GBIF/iNaturalist.
        data.species("Vulpes vulpes", "Vulpes", "Canidae", "Carnivora", "Mammalia", "Animalia");
        AppUser owner = data.user("uploader");
        Long cid = owner.currentCollection.id;
        cleaner.deleteMedia(cid);
        String cookie = TestData.login(owner);

        UUID first = UUID.randomUUID();
        upload(cookie, cid, first, "hash-v1", null).statusCode(200)
            .body("uploaded", equalTo(1)).body("failed", equalTo(0));

        Photo photo = Photo.find("collection.id", cid).firstResult();
        assertEquals("France", photo.country);
        assertEquals("Provence", photo.region);
        assertEquals("(mâle)", photo.details);
        assertEquals(2026, photo.year);
        assertTrue(Files.exists(cleaner.dir(cid, "vignettes").resolve(PATH)));
        assertTrue(Files.exists(cleaner.dir(cid, "small").resolve(PATH)));
        assertEquals(1, UploadAction.<UploadAction>findById(first).imagesUploaded);

        // Photo modifiée : l'ancienne version est supprimée, la nouvelle ajoutée.
        UUID second = UUID.randomUUID();
        upload(cookie, cid, second, "hash-v2", List.of(PATH + ":hash-v1")).statusCode(200)
            .body("deleted", equalTo(1)).body("uploaded", equalTo(1));
        assertEquals(1, Photo.count("collection.id", cid));
        assertEquals("hash-v2", Photo.<Photo>find("collection.id", cid).firstResult().hash);
    }

    @Test
    void upload_reserve_au_proprietaire_hors_compte_temoin() throws Exception {
        AppUser owner = data.user("upload-proprio");
        AppUser viewer = data.user("upload-vue");
        AppUser demo = data.demoUser();
        data.share(owner.currentCollection, viewer);

        upload(TestData.login(viewer), owner.currentCollection.id, UUID.randomUUID(), "h", null).statusCode(403);
        upload(TestData.login(demo), demo.currentCollection.id, UUID.randomUUID(), "h", null).statusCode(403);
        assertEquals(0, Photo.count("collection.id", owner.currentCollection.id));
    }

    @Test
    void upload_id_invalide() throws Exception {
        AppUser owner = data.user("upload-id");
        given().cookie("speciarium_session", TestData.login(owner))
            .multiPart("upload_id", "pas-un-uuid")
            .multiPart("metadata", "[]")
            .post("/api/upload-images/" + owner.currentCollection.id)
            .then().statusCode(400);
    }
}
