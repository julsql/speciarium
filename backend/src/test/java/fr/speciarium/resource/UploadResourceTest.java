package fr.speciarium.resource;

import com.fasterxml.jackson.databind.ObjectMapper;
import fr.speciarium.collection.CollectionCleaner;
import fr.speciarium.model.AppUser;
import fr.speciarium.model.Photo;
import fr.speciarium.model.Species;
import fr.speciarium.support.StubTaxonomyApi;
import fr.speciarium.support.TestData;
import fr.speciarium.upload.ImageResizerTest;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.builder.MultiPartSpecBuilder;
import io.restassured.http.ContentType;
import io.restassured.path.json.JsonPath;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.http.HttpTimeoutException;
import java.nio.file.Files;
import java.util.*;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.*;

/** Upload v2 de bout en bout : lots en file (202), finalisation, statut. */
@QuarkusTest
class UploadResourceTest {

    private static final String PATH = "France/Provence/Vulpes vulpes (mâle) ID0001.jpg";
    private static final ObjectMapper JSON = new ObjectMapper();

    @Inject TestData data;
    @Inject CollectionCleaner cleaner;

    record Item(String path, String hash, byte[] bytes) {
        Item(String path, String hash) {
            this(path, hash, jpeg());
        }
    }

    private static byte[] jpeg() {
        try {
            BufferedImage img = new BufferedImage(40, 30, BufferedImage.TYPE_INT_RGB);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(img, "jpg", out);
            return out.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static io.restassured.response.ValidatableResponse batch(
            String cookie, Long collectionId, UUID uploadId, Item... items) throws Exception {
        List<Map<String, Object>> meta = new ArrayList<>();
        var req = given().cookie("speciarium_session", cookie).multiPart("upload_id", uploadId.toString());
        for (Item item : items) {
            meta.add(Map.of("filepath", item.path(), "hash", item.hash(), "datetime", "2026:05:14 10:00:00"));
            req = req.multiPart("images", "photo.bin", item.bytes(), "application/octet-stream");
        }
        req = req.multiPart(new MultiPartSpecBuilder(JSON.writeValueAsString(meta))
            .controlName("metadata").charset("UTF-8").build());
        return req.post("/api/upload-images/" + collectionId).then();
    }

    private static io.restassured.response.ValidatableResponse finalizeUpload(
            String cookie, Long collectionId, UUID uploadId, List<String> toDelete) {
        return given().cookie("speciarium_session", cookie).contentType(ContentType.JSON)
            .body(Map.of("upload_id", uploadId.toString(), "imageToDelete", toDelete))
            .post("/api/upload-images/" + collectionId + "/finalize").then();
    }

    /** Attend le statut `done` (ou `failed`) et le renvoie. */
    private static JsonPath awaitEnd(String cookie, UUID uploadId) throws InterruptedException {
        long end = System.currentTimeMillis() + 20_000;
        while (System.currentTimeMillis() < end) {
            JsonPath status = given().cookie("speciarium_session", cookie)
                .get("/api/upload-images/status/" + uploadId).then().statusCode(200).extract().jsonPath();
            if (Set.of("done", "failed").contains(status.getString("status"))) return status;
            Thread.sleep(50);
        }
        fail("upload " + uploadId + " non terminé");
        return null;
    }

    private void fox() {
        // Espèce connue : pas de résolution taxonomique.
        data.species("Vulpes vulpes", "Vulpes", "Canidae", "Carnivora", "Mammalia", "Animalia");
    }

    private static List<Photo> photos(Long collectionId) {
        return QuarkusTransaction.requiringNew().call(() -> Photo.<Photo>list("collection.id", collectionId));
    }

    @Test
    void ajout_puis_modification_d_une_photo_suppression_apres_traitement() throws Exception {
        fox();
        AppUser owner = data.user("uploader");
        Long cid = owner.currentCollection.id;
        cleaner.deleteMedia(cid);
        String cookie = TestData.login(owner);

        UUID first = UUID.randomUUID();
        batch(cookie, cid, first, new Item(PATH, "hash-v1")).statusCode(202)
            .body("accepted", equalTo(1)).body("skipped", equalTo(0)).body("uploadId", equalTo(first.toString()));
        finalizeUpload(cookie, cid, first, List.of()).statusCode(202);
        JsonPath status = awaitEnd(cookie, first);
        assertEquals("done", status.getString("status"));
        assertEquals(1, status.getInt("added"));
        assertEquals(1, status.getInt("processed"));
        assertEquals(1, status.getInt("total"));

        Photo photo = photos(cid).get(0);
        assertEquals("France", photo.country);
        assertEquals("Provence", photo.region);
        assertEquals("(mâle)", photo.details);
        assertEquals(2026, photo.year);
        assertTrue(Files.exists(cleaner.dir(cid, "vignettes").resolve(PATH)));
        assertTrue(Files.exists(cleaner.dir(cid, "small").resolve(PATH)));

        // Même chemin, nouveau contenu : l'ancienne ligne est supprimée à la finalisation,
        // APRÈS l'ajout, sans emporter les fichiers de la nouvelle version.
        UUID second = UUID.randomUUID();
        batch(cookie, cid, second, new Item(PATH, "hash-v2")).statusCode(202).body("accepted", equalTo(1));
        finalizeUpload(cookie, cid, second, List.of(PATH + ":hash-v1")).statusCode(202);
        status = awaitEnd(cookie, second);
        assertEquals("done", status.getString("status"));
        assertEquals(1, status.getInt("added"));
        assertEquals(1, status.getInt("deleted"));
        List<Photo> after = photos(cid);
        assertEquals(1, after.size());
        assertEquals("hash-v2", after.get(0).hash);
        assertTrue(Files.exists(cleaner.dir(cid, "vignettes").resolve(PATH)));
        assertTrue(Files.exists(cleaner.dir(cid, "small").resolve(PATH)));
    }

    @Test
    void renommage_compte_modifie_et_garde_l_upload_d_origine() throws Exception {
        fox();
        AppUser owner = data.user("renomme");
        Long cid = owner.currentCollection.id;
        String cookie = TestData.login(owner);
        String moved = "France/Vulpes vulpes ID0002.jpg";

        UUID first = UUID.randomUUID();
        batch(cookie, cid, first, new Item(PATH, "meme-hash")).statusCode(202);
        finalizeUpload(cookie, cid, first, List.of()).statusCode(202);
        awaitEnd(cookie, first);

        UUID second = UUID.randomUUID();
        batch(cookie, cid, second, new Item(moved, "meme-hash")).statusCode(202);
        finalizeUpload(cookie, cid, second, List.of(PATH + ":meme-hash")).statusCode(202);
        JsonPath status = awaitEnd(cookie, second);
        assertEquals(0, status.getInt("added"));
        assertEquals(1, status.getInt("changed"));
        assertEquals(0, status.getInt("deleted"));

        List<Photo> after = photos(cid);
        assertEquals(1, after.size());
        assertTrue(after.get(0).thumbnail.endsWith(moved));
        UUID origin = QuarkusTransaction.requiringNew().call(() ->
            Photo.<Photo>findById(after.get(0).id).uploadAction.uploadId);
        assertEquals(first, origin);
        assertFalse(Files.exists(cleaner.dir(cid, "small").resolve(PATH)));
    }

    @Test
    void renvoi_d_un_lot_idempotent() throws Exception {
        fox();
        AppUser owner = data.user("retry");
        Long cid = owner.currentCollection.id;
        String cookie = TestData.login(owner);
        UUID upload = UUID.randomUUID();

        batch(cookie, cid, upload, new Item(PATH, "h1"), new Item(PATH, "h1")).statusCode(202)
            .body("accepted", equalTo(1)).body("skipped", equalTo(1));
        batch(cookie, cid, upload, new Item(PATH, "h1")).statusCode(202)
            .body("accepted", equalTo(0)).body("skipped", equalTo(1));
        finalizeUpload(cookie, cid, upload, List.of()).statusCode(202);
        finalizeUpload(cookie, cid, upload, List.of()).statusCode(202);
        JsonPath status = awaitEnd(cookie, upload);
        assertEquals(1, status.getInt("total"));
        assertEquals(1, photos(cid).size());

        // Envoi suivant : déjà en base → ignoré
        UUID next = UUID.randomUUID();
        batch(cookie, cid, next, new Item(PATH, "h1")).statusCode(202)
            .body("accepted", equalTo(0)).body("skipped", equalTo(1));
        // Lot après finalisation : refusé
        batch(cookie, cid, upload, new Item("France/Vulpes vulpes 3.jpg", "h3")).statusCode(409);
    }

    @Test
    void chemin_hors_collection_refuse() throws Exception {
        AppUser owner = data.user("traversal");
        Long cid = owner.currentCollection.id;
        String cookie = TestData.login(owner);
        batch(cookie, cid, UUID.randomUUID(), new Item("../../../../evil/Vulpes vulpes 1.jpg", "x"))
            .statusCode(400).body("error", equalTo("invalid_path"));
        assertFalse(Files.exists(cleaner.dir(cid, "vignettes").getParent().getParent().resolve("evil")));
        assertEquals(0, photos(cid).size());
    }

    @Test
    void echecs_comptes_avec_message() throws Exception {
        fox();
        AppUser owner = data.user("echec");
        Long cid = owner.currentCollection.id;
        String cookie = TestData.login(owner);
        UUID upload = UUID.randomUUID();
        batch(cookie, cid, upload,
            new Item("France/Vulpes vulpes 1.jpg", "ok", jpeg()),
            new Item("France/Vulpes vulpes 2.jpg", "ko", "pas une image".getBytes())).statusCode(202);
        finalizeUpload(cookie, cid, upload, List.of()).statusCode(202);
        JsonPath status = awaitEnd(cookie, upload);
        assertEquals("done", status.getString("status"));
        assertEquals(2, status.getInt("processed"));
        assertEquals(1, status.getInt("failed"));
        assertEquals("France/Vulpes vulpes 2.jpg", status.getString("errors[0].path"));
        assertEquals("Image illisible", status.getString("errors[0].message"));
        assertEquals(1, photos(cid).size());
    }

    @Test
    void webp_accepte() throws Exception {
        fox();
        AppUser owner = data.user("webp");
        Long cid = owner.currentCollection.id;
        String cookie = TestData.login(owner);
        UUID upload = UUID.randomUUID();
        String path = "France/Vulpes vulpes 9.webp";
        batch(cookie, cid, upload, new Item(path, "w", ImageResizerTest.WEBP)).statusCode(202);
        finalizeUpload(cookie, cid, upload, List.of()).statusCode(202);
        assertEquals(1, awaitEnd(cookie, upload).getInt("added"));
        assertTrue(Files.exists(cleaner.dir(cid, "vignettes").resolve(path)));
    }

    @Test
    void espece_inconnue_creee_sans_taxonomie_si_timeout() throws Exception {
        AppUser owner = data.user("timeout");
        Long cid = owner.currentCollection.id;
        String cookie = TestData.login(owner);
        String latin = "Testus timeout" + UUID.randomUUID().toString().substring(0, 6);
        UUID upload = UUID.randomUUID();
        StubTaxonomyApi.failWith = new HttpTimeoutException("request timed out");
        try {
            batch(cookie, cid, upload, new Item("France/" + latin + " 1.jpg", "t1"),
                new Item("France/" + latin + " 2.jpg", "t2")).statusCode(202);
            finalizeUpload(cookie, cid, upload, List.of()).statusCode(202);
            assertEquals(2, awaitEnd(cookie, upload).getInt("added"));
        } finally {
            StubTaxonomyApi.failWith = null;
        }
        Species s = QuarkusTransaction.requiringNew().call(() -> Species.findByLatinName(latin));
        assertNotNull(s);
        assertEquals("Testus", s.genus);
        assertEquals("", s.family);
        assertEquals("", s.kingdom);
    }

    @Test
    void finalisation_sans_image_applique_les_suppressions() throws Exception {
        fox();
        AppUser owner = data.user("suppr");
        Long cid = owner.currentCollection.id;
        String cookie = TestData.login(owner);
        UUID first = UUID.randomUUID();
        batch(cookie, cid, first, new Item(PATH, "a")).statusCode(202);
        finalizeUpload(cookie, cid, first, List.of()).statusCode(202);
        awaitEnd(cookie, first);

        UUID second = UUID.randomUUID();
        finalizeUpload(cookie, cid, second, List.of(PATH + ":a", "mal-forme")).statusCode(202);
        JsonPath status = awaitEnd(cookie, second);
        assertEquals("done", status.getString("status"));
        assertEquals(2, status.getInt("deleted"));
        assertEquals(0, photos(cid).size());
        assertFalse(Files.exists(cleaner.dir(cid, "small").resolve(PATH)));
    }

    @Test
    void upload_reserve_au_proprietaire_hors_compte_temoin() throws Exception {
        AppUser owner = data.user("upload-proprio");
        AppUser viewer = data.user("upload-vue");
        AppUser demo = data.demoUser();
        data.share(owner.currentCollection, viewer);
        Long cid = owner.currentCollection.id;

        batch(TestData.login(viewer), cid, UUID.randomUUID(), new Item(PATH, "h")).statusCode(403);
        batch(TestData.login(demo), demo.currentCollection.id, UUID.randomUUID(), new Item(PATH, "h"))
            .statusCode(403);
        finalizeUpload(TestData.login(viewer), cid, UUID.randomUUID(), List.of()).statusCode(403);
        assertEquals(0, photos(cid).size());
    }

    @Test
    void statut_reserve_a_l_auteur_de_l_envoi() throws Exception {
        fox();
        AppUser owner = data.user("statut");
        AppUser other = data.user("statut-autre");
        data.share(owner.currentCollection, other);
        String cookie = TestData.login(owner);
        UUID upload = UUID.randomUUID();
        batch(cookie, owner.currentCollection.id, upload, new Item(PATH, "s")).statusCode(202);

        given().cookie("speciarium_session", cookie).get("/api/upload-images/status/" + upload)
            .then().statusCode(200)
            .body("uploadId", equalTo(upload.toString()))
            .body("collectionId", equalTo(owner.currentCollection.id.intValue()))
            .body("total", equalTo(1));
        given().cookie("speciarium_session", TestData.login(other)).get("/api/upload-images/status/" + upload)
            .then().statusCode(403);
        given().cookie("speciarium_session", cookie).get("/api/upload-images/status/" + UUID.randomUUID())
            .then().statusCode(404);
        given().get("/api/upload-images/status/" + upload).then().statusCode(401);
    }

    @Test
    void upload_id_invalide() {
        AppUser owner = data.user("upload-id");
        given().cookie("speciarium_session", TestData.login(owner))
            .multiPart("upload_id", "pas-un-uuid")
            .multiPart("metadata", "[]")
            .post("/api/upload-images/" + owner.currentCollection.id)
            .then().statusCode(400).body("error", equalTo("upload_id_invalid"));
    }
}
