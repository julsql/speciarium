package fr.speciarium.upload;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Photo;
import fr.speciarium.model.UploadAction;
import fr.speciarium.support.TestData;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/** Reprise au démarrage : images en staging d'un upload `finalizing` traitées puis finalisées. */
@QuarkusTest
class UploadQueueResumeTest {

    @Inject TestData data;
    @Inject UploadService service;
    @Inject UploadQueue queue;

    @Test
    void creation_concurrente_d_une_espece_sans_doublon() throws Exception {
        String latin = "Concurrens species" + UUID.randomUUID().toString().substring(0, 6);
        var pool = java.util.concurrent.Executors.newFixedThreadPool(6);
        try {
            var start = new java.util.concurrent.CountDownLatch(1);
            List<java.util.concurrent.Future<Long>> ids = new java.util.ArrayList<>();
            for (int i = 0; i < 6; i++) {
                ids.add(pool.submit(() -> {
                    start.await();
                    return service.findOrCreateSpecies(latin, () -> TaxonomyService.empty(latin));
                }));
            }
            start.countDown();
            Long first = ids.get(0).get();
            for (var id : ids) assertEquals(first, id.get());
        } finally {
            pool.shutdown();
        }
        assertEquals(1L, (long) QuarkusTransaction.requiringNew().call(
            () -> fr.speciarium.model.Species.count("latinName", latin)));
    }

    @Test
    void reprise_des_images_en_staging() throws Exception {
        data.species("Vulpes vulpes", "Vulpes", "Canidae", "Carnivora", "Mammalia", "Animalia");
        AppUser owner = data.user("reprise");
        Long cid = owner.currentCollection.id;
        UUID uploadId = UUID.randomUUID();
        service.ensureUploadAction(uploadId, owner.id, cid);

        // état laissé par un arrêt du serveur : image en staging, finalisation demandée
        Path received = Files.createTempFile("recu", ".jpg");
        ImageIO.write(new BufferedImage(20, 20, BufferedImage.TYPE_INT_RGB), "jpg", received.toFile());
        String path = "France/Vulpes vulpes 42.jpg";
        queue.stage(uploadId, cid, received, new UploadService.ImageMeta(path, "repris", null, 45.0, 5.0));
        service.addTotal(uploadId, 1);
        queue.writeFinalizeRequest(uploadId, List.of());
        service.setStatus(uploadId, UploadAction.STATUS_FINALIZING);

        queue.resumePending();

        long end = System.currentTimeMillis() + 20_000;
        UploadStatus status = service.status(uploadId).orElseThrow();
        while (!"done".equals(status.status()) && System.currentTimeMillis() < end) {
            Thread.sleep(50);
            status = service.status(uploadId).orElseThrow();
        }
        assertEquals("done", status.status());
        assertEquals(1, status.added());
        Photo photo = QuarkusTransaction.requiringNew().call(() -> Photo.<Photo>find("collection.id", cid).firstResult());
        assertEquals(45.0, photo.latitude);
        assertFalse(Files.exists(queue.stagingDir(uploadId)), "staging nettoyé");
    }
}
