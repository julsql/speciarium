package fr.speciarium.collection;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.Photo;
import fr.speciarium.model.Species;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.OffsetDateTime;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
class CollectionCleanerTest {

    @Inject TestData data;
    @Inject CollectionCleaner cleaner;

    @Test
    void nettoie_lignes_sans_fichier_et_fichiers_orphelins() throws Exception {
        AppUser owner = data.user("menage");
        Collection c = owner.currentCollection;
        cleaner.deleteMedia(c.id); // dossier média temporaire partagé entre exécutions
        Species ghost = data.species("Ursus arctos");
        Photo kept = data.photo(c, owner, data.species("Lynx lynx"), "France", "", OffsetDateTime.now());
        Photo missing = data.photo(c, owner, ghost, "France", "", OffsetDateTime.now());

        String keptName = kept.photo.substring(kept.photo.lastIndexOf('/') + 1);
        for (String size : new String[]{"vignettes", "small"}) {
            Path dir = cleaner.dir(c.id, size);
            Files.createDirectories(dir);
            Files.writeString(dir.resolve(keptName), "x");
        }
        Path orphan = cleaner.dir(c.id, "vignettes").resolve("France/orphelin.jpg");
        Files.createDirectories(orphan.getParent());
        Files.writeString(orphan, "x");

        given().cookie("speciarium_session", TestData.login(owner))
            .post("/api/collections/" + c.id + "/clean")
            .then().statusCode(200)
            .body("photoRowDelete", equalTo(1))
            .body("fileDelete", equalTo(1));

        assertNotNull(Photo.findById(kept.id));
        assertNull(Photo.findById(missing.id));
        assertNull(Species.findById(ghost.id));
        assertFalse(Files.exists(orphan));
        cleaner.deleteMedia(c.id);
        assertFalse(Files.exists(cleaner.dir(c.id, "small")));
    }

    @Test
    void reserve_au_proprietaire() {
        AppUser owner = data.user("menage-proprio");
        AppUser viewer = data.user("menage-vue");
        data.share(owner.currentCollection, viewer);
        given().cookie("speciarium_session", TestData.login(viewer))
            .post("/api/collections/" + owner.currentCollection.id + "/clean")
            .then().statusCode(403);
    }
}
