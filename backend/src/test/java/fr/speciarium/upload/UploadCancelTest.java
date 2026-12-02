package fr.speciarium.upload;

import com.fasterxml.jackson.databind.ObjectMapper;
import fr.speciarium.collection.CollectionCleaner;
import fr.speciarium.model.AppUser;
import fr.speciarium.model.Photo;
import fr.speciarium.model.Species;
import fr.speciarium.model.UploadAction;
import fr.speciarium.support.TestData;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.builder.MultiPartSpecBuilder;
import io.restassured.http.ContentType;
import io.restassured.path.json.JsonPath;
import io.restassured.response.ValidatableResponse;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.*;

/** Annulation d'un upload avec rollback complet (docs/upload-contract.md, « Annulation »). */
@QuarkusTest
class UploadCancelTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String CHANGED = "France/Provence/Vulpes vulpes (mâle) ID0001.jpg";
    private static final String RENAMED_FROM = "France/Vulpes vulpes ID0005.jpg";
    private static final String RENAMED_TO = "France/Bretagne/Vulpes vulpes ID0006.jpg";

    @Inject TestData data;
    @Inject CollectionCleaner cleaner;
    @Inject UploadService service;
    @Inject UploadQueue queue;
    @Inject ImageResizer resizer;

    record Item(String path, String hash, byte[] bytes) {}

    private static byte[] jpeg(int w, int h, Color color) {
        try {
            BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = img.createGraphics();
            g.setColor(color);
            g.fillRect(0, 0, w, h);
            g.dispose();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(img, "jpg", out);
            return out.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static ValidatableResponse batch(String cookie, Long cid, UUID uploadId, Item... items)
            throws Exception {
        List<Map<String, Object>> meta = new ArrayList<>();
        var req = given().cookie("speciarium_session", cookie).multiPart("upload_id", uploadId.toString());
        for (Item item : items) {
            meta.add(Map.of("filepath", item.path(), "hash", item.hash(), "datetime", "2026:05:14 10:00:00"));
            req = req.multiPart("images", "photo.bin", item.bytes(), "application/octet-stream");
        }
        req = req.multiPart(new MultiPartSpecBuilder(JSON.writeValueAsString(meta))
            .controlName("metadata").charset("UTF-8").build());
        return req.post("/api/upload-images/" + cid).then();
    }

    private static ValidatableResponse finalizeUpload(String cookie, Long cid, UUID uploadId, List<String> del) {
        return given().cookie("speciarium_session", cookie).contentType(ContentType.JSON)
            .body(Map.of("upload_id", uploadId.toString(), "imageToDelete", del))
            .post("/api/upload-images/" + cid + "/finalize").then();
    }

    private static ValidatableResponse cancel(String cookie, Long cid, UUID uploadId) {
        var req = given().contentType(ContentType.JSON).body(Map.of("upload_id", uploadId.toString()));
        if (cookie != null) req = req.cookie("speciarium_session", cookie);
        return req.post("/api/upload-images/" + cid + "/cancel").then();
    }

    private static JsonPath awaitStatus(String cookie, UUID uploadId, Set<String> expected) throws Exception {
        long end = System.currentTimeMillis() + 20_000;
        JsonPath status = null;
        while (System.currentTimeMillis() < end) {
            status = given().cookie("speciarium_session", cookie)
                .get("/api/upload-images/status/" + uploadId).then().statusCode(200).extract().jsonPath();
            if (expected.contains(status.getString("status"))) return status;
            Thread.sleep(30);
        }
        fail("statut " + expected + " non atteint : " + (status == null ? null : status.getString("status")));
        return null;
    }

    private static JsonPath awaitProcessed(String cookie, UUID uploadId, int processed) throws Exception {
        long end = System.currentTimeMillis() + 20_000;
        while (System.currentTimeMillis() < end) {
            JsonPath status = given().cookie("speciarium_session", cookie)
                .get("/api/upload-images/status/" + uploadId).then().statusCode(200).extract().jsonPath();
            if (status.getInt("processed") >= processed) return status;
            Thread.sleep(30);
        }
        fail("images non traitées");
        return null;
    }

    /** Lignes (id, vignette, hash, upload d'origine) de la collection. */
    private static Set<String> rows(Long cid) {
        return QuarkusTransaction.requiringNew().call(() -> {
            Set<String> rows = new TreeSet<>();
            for (Photo p : Photo.<Photo>list("collection.id", cid)) {
                rows.add(p.id + "|" + p.thumbnail + "|" + p.photo + "|" + p.hash + "|" + p.specie.id + "|"
                    + (p.uploadAction == null ? null : p.uploadAction.uploadId));
            }
            return rows;
        });
    }

    /** Fichiers de la collection : chemin relatif → sha256. */
    private Map<String, String> files(Long cid) throws Exception {
        Path root = cleaner.dir(cid, "vignettes").getParent();
        Map<String, String> files = new TreeMap<>();
        if (!Files.exists(root)) return files;
        try (Stream<Path> walk = Files.walk(root)) {
            for (Path p : walk.toList()) {
                String rel = root.relativize(p).toString();
                if (Files.isDirectory(p)) files.put(rel + "/", "dir");
                else files.put(rel, HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(p))));
            }
        }
        return files;
    }

    private static long speciesCount(String latin) {
        return QuarkusTransaction.requiringNew().call(() -> Species.count("latinName", latin));
    }

    private void fox() {
        data.species("Vulpes vulpes", "Vulpes", "Canidae", "Carnivora", "Mammalia", "Animalia");
    }

    @Test
    void annulation_en_cours_restaure_exactement_l_etat_precedent() throws Exception {
        fox();
        AppUser owner = data.user("annule");
        Long cid = owner.currentCollection.id;
        cleaner.deleteMedia(cid);
        String cookie = TestData.login(owner);

        // état initial : deux photos importées et finalisées
        UUID initial = UUID.randomUUID();
        batch(cookie, cid, initial,
            new Item(CHANGED, "v1", jpeg(40, 30, Color.RED)),
            new Item(RENAMED_FROM, "r", jpeg(50, 30, Color.BLUE))).statusCode(202);
        finalizeUpload(cookie, cid, initial, List.of()).statusCode(202);
        assertEquals("done", awaitStatus(cookie, initial, Set.of("done", "failed")).getString("status"));
        Set<String> rowsBefore = rows(cid);
        Map<String, String> filesBefore = files(cid);
        assertEquals(2, rowsBefore.size());

        // import à annuler : modification (même chemin), renommage, nouvelle espèce
        String latin = "Testus annulus" + UUID.randomUUID().toString().substring(0, 6);
        UUID upload = UUID.randomUUID();
        batch(cookie, cid, upload,
            new Item(CHANGED, "v2", jpeg(60, 40, Color.GREEN)),
            new Item(RENAMED_TO, "r", jpeg(50, 30, Color.BLUE)),
            new Item("France/" + latin + " 1.jpg", "n1", jpeg(30, 30, Color.YELLOW))).statusCode(202);
        JsonPath mid = awaitProcessed(cookie, upload, 3);
        assertEquals(3, mid.getInt("added") + mid.getInt("changed"));
        assertNotEquals(filesBefore, files(cid), "le traitement a bien écrit avant l'annulation");
        assertEquals(1, speciesCount(latin));

        // une image en vol : ligne commitée, fichiers pas encore écrits
        String inFlight = "France/Vulpes vulpes ID0007.jpg";
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        UploadQueue.afterPersistHook = (id, path) -> {
            if (!id.equals(upload) || !path.equals(inFlight)) return;
            entered.countDown();
            try {
                release.await(10, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        };
        try {
            batch(cookie, cid, upload, new Item(inFlight, "f", jpeg(20, 20, Color.WHITE))).statusCode(202);
            assertTrue(entered.await(10, TimeUnit.SECONDS));

            cancel(cookie, cid, upload).statusCode(202).body("status", equalTo("cancelling"));
            // pendant le rollback : plus aucun lot accepté
            batch(cookie, cid, upload, new Item("France/Vulpes vulpes ID0008.jpg", "g", jpeg(20, 20, Color.BLACK)))
                .statusCode(409).body("error", equalTo("upload_closed"));
            release.countDown();
            JsonPath end = awaitStatus(cookie, upload, Set.of("cancelled"));
            assertEquals(0, end.getInt("added"));
            assertEquals(0, end.getInt("changed"));
            assertEquals(0, end.getInt("deleted"));
        } finally {
            release.countDown();
            UploadQueue.afterPersistHook = null;
        }

        assertEquals(rowsBefore, rows(cid));
        assertEquals(filesBefore, files(cid));
        assertEquals(0, speciesCount(latin), "espèce créée pour l'import supprimée");
        assertEquals(1, speciesCount("Vulpes vulpes"));
        assertFalse(Files.exists(queue.stagingDir(upload)), "staging supprimé");

        // après annulation : lot et finalisation refusés, annulation idempotente
        batch(cookie, cid, upload, new Item("France/Vulpes vulpes ID0009.jpg", "h", jpeg(20, 20, Color.GRAY)))
            .statusCode(409).body("error", equalTo("upload_closed"))
            .body("message", equalTo("Cet envoi a été annulé."));
        finalizeUpload(cookie, cid, upload, List.of()).statusCode(409).body("error", equalTo("upload_closed"));
        cancel(cookie, cid, upload).statusCode(202).body("status", equalTo("cancelled"));
        assertEquals(rowsBefore, rows(cid));
    }

    @Test
    void annulation_possible_pendant_le_traitement_puis_trop_tard_une_fois_la_finalisation_appliquee()
            throws Exception {
        fox();
        AppUser owner = data.user("annule-tard");
        Long cid = owner.currentCollection.id;
        String cookie = TestData.login(owner);

        // finalisation demandée mais pas encore appliquée (images en cours) : annulable
        UUID requested = UUID.randomUUID();
        service.ensureUploadAction(requested, owner.id, cid);
        service.setStatus(requested, UploadAction.STATUS_FINALIZING);
        cancel(cookie, cid, requested).statusCode(202);
        awaitStatus(cookie, requested, Set.of("cancelled"));

        // application de la finalisation commencée : trop tard
        UUID upload = UUID.randomUUID();
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        UploadQueue.beforeApplyHook = id -> {
            if (!id.equals(upload)) return;
            entered.countDown();
            try {
                release.await(10, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        };
        try {
            batch(cookie, cid, upload, new Item(CHANGED, "t", jpeg(20, 20, Color.RED))).statusCode(202);
            finalizeUpload(cookie, cid, upload, List.of()).statusCode(202);
            assertTrue(entered.await(10, TimeUnit.SECONDS));
            cancel(cookie, cid, upload).statusCode(409).body("error", equalTo("upload_finalizing"))
                .body("message", equalTo("Trop tard pour annuler : l'import est en cours de finalisation."));
        } finally {
            release.countDown();
            UploadQueue.beforeApplyHook = null;
        }
        awaitStatus(cookie, upload, Set.of("done"));
        cancel(cookie, cid, upload).statusCode(409).body("error", equalTo("upload_finished"));
        assertEquals(1, rows(cid).size());
    }

    @Test
    void annulation_reservee_au_proprietaire_hors_compte_temoin() throws Exception {
        fox();
        AppUser owner = data.user("annule-proprio");
        AppUser viewer = data.user("annule-vue");
        AppUser demo = data.demoUser();
        data.share(owner.currentCollection, viewer);
        Long cid = owner.currentCollection.id;
        String cookie = TestData.login(owner);
        UUID upload = UUID.randomUUID();
        batch(cookie, cid, upload, new Item(CHANGED, "p", jpeg(20, 20, Color.RED))).statusCode(202);
        awaitProcessed(cookie, upload, 1);

        cancel(null, cid, upload).statusCode(401);
        cancel(TestData.login(viewer), cid, upload).statusCode(403);
        cancel(TestData.login(demo), demo.currentCollection.id, upload).statusCode(403);
        // l'upload d'un autre utilisateur, depuis sa propre collection
        cancel(TestData.login(viewer), viewer.currentCollection.id, upload)
            .statusCode(409).body("error", equalTo("upload_id_conflict"));
        given().cookie("speciarium_session", cookie).contentType(ContentType.JSON).body(Map.of())
            .post("/api/upload-images/" + cid + "/cancel").then()
            .statusCode(400).body("error", equalTo("upload_id_required"));
        assertEquals("running", service.status(upload).orElseThrow().status());

        cancel(cookie, cid, upload).statusCode(202);
        awaitStatus(cookie, upload, Set.of("cancelled"));
        assertTrue(rows(cid).isEmpty());
    }

    @Test
    void annulation_avant_tout_lot_puis_lot_en_retard_refuse() throws Exception {
        fox();
        AppUser owner = data.user("annule-vide");
        Long cid = owner.currentCollection.id;
        String cookie = TestData.login(owner);
        UUID upload = UUID.randomUUID();

        cancel(cookie, cid, upload).statusCode(202).body("status", equalTo("cancelled"));
        cancel(cookie, cid, upload).statusCode(202).body("status", equalTo("cancelled"));
        batch(cookie, cid, upload, new Item(CHANGED, "late", jpeg(20, 20, Color.RED)))
            .statusCode(409).body("error", equalTo("upload_closed"));
        assertTrue(rows(cid).isEmpty());
        assertFalse(Files.exists(queue.stagingDir(upload)));
    }

    @Test
    void reprise_au_demarrage_termine_le_rollback_et_nettoie_les_annules() throws Exception {
        fox();
        AppUser owner = data.user("annule-reprise");
        Long cid = owner.currentCollection.id;
        cleaner.deleteMedia(cid);
        String cookie = TestData.login(owner);

        UUID initial = UUID.randomUUID();
        batch(cookie, cid, initial, new Item(CHANGED, "v1", jpeg(40, 30, Color.RED))).statusCode(202);
        finalizeUpload(cookie, cid, initial, List.of()).statusCode(202);
        awaitStatus(cookie, initial, Set.of("done"));
        Set<String> rowsBefore = rows(cid);
        Map<String, String> filesBefore = files(cid);

        // état laissé par un arrêt en plein rollback : modification déjà écrite, journal présent
        UUID interrupted = UUID.randomUUID();
        service.ensureUploadAction(interrupted, owner.id, cid);
        Long fox = QuarkusTransaction.requiringNew().call(() -> Species.findByLatinName("Vulpes vulpes").id);
        service.persistPhoto(interrupted, cid, fox, new UploadService.NewPhoto("v2",
            new PhotoMetadataExtractor.Location("France", "Provence", "Europe"), "", null, null,
            ImageResizer.url(cid, "small", CHANGED), ImageResizer.url(cid, "vignettes", CHANGED)));
        resizer.protect(queue.stagingDir(interrupted), cid, CHANGED);
        Files.write(cleaner.dir(cid, "vignettes").resolve(CHANGED), jpeg(10, 10, Color.GREEN));
        Files.write(cleaner.dir(cid, "small").resolve(CHANGED), jpeg(10, 10, Color.GREEN));
        service.setStatus(interrupted, UploadAction.STATUS_CANCELLING);
        assertNotEquals(filesBefore, files(cid));

        // upload déjà annulé dont le staging n'a pas été supprimé
        UUID leftover = UUID.randomUUID();
        service.ensureUploadAction(leftover, owner.id, cid, UploadAction.STATUS_CANCELLED);
        Files.createDirectories(queue.stagingDir(leftover));
        Files.writeString(queue.stagingDir(leftover).resolve("orphelin.bin"), "x");

        queue.resumePending();

        awaitStatus(cookie, interrupted, Set.of("cancelled"));
        assertEquals(rowsBefore, rows(cid));
        assertEquals(filesBefore, files(cid));
        assertFalse(Files.exists(queue.stagingDir(interrupted)));
        assertFalse(Files.exists(queue.stagingDir(leftover)));
        assertEquals("cancelled", service.status(leftover).orElseThrow().status());
    }
}
