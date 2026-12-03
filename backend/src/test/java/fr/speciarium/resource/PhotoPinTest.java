package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.Photo;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.util.UUID;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

@QuarkusTest
class PhotoPinTest {

    @Inject TestData data;

    @Test
    void epingler_place_la_photo_en_tete_et_n_en_garde_qu_une() {
        AppUser user = data.user("pin");
        Collection col = Collection.<Collection>find("owner.id", user.id).firstResult();
        var species = data.species("Pin" + UUID.randomUUID().toString().substring(0, 6).toLowerCase() + " sp");
        Photo older = data.photo(col, user, species, "France", "", OffsetDateTime.now().minusDays(2));
        Photo newer = data.photo(col, user, species, "France", "", OffsetDateTime.now());
        String cookie = TestData.login(user);

        given().cookie("speciarium_session", cookie).put("/api/photos/" + older.id + "/pin")
            .then().statusCode(204);
        given().cookie("speciarium_session", cookie).get("/api/species/" + species.id)
            .then().statusCode(200)
            .body("allPhotos[0].id", equalTo(older.id.intValue()))
            .body("allPhotos[0].pinned", equalTo(true));

        // Épingler une autre photo retire l'ancienne épingle (contrainte : une par espèce)
        given().cookie("speciarium_session", cookie).put("/api/photos/" + newer.id + "/pin")
            .then().statusCode(204);
        given().cookie("speciarium_session", cookie).get("/api/species/" + species.id)
            .then().statusCode(200)
            .body("allPhotos[0].id", equalTo(newer.id.intValue()))
            .body("allPhotos.findAll { it.pinned }.size()", equalTo(1));

        given().cookie("speciarium_session", cookie).delete("/api/photos/" + newer.id + "/pin")
            .then().statusCode(204);
        given().cookie("speciarium_session", cookie).get("/api/species/" + species.id)
            .then().body("allPhotos.findAll { it.pinned }.size()", equalTo(0));
    }

    @Test
    void seul_le_proprietaire_peut_epingler() {
        AppUser owner = data.user("pinowner");
        Collection col = Collection.<Collection>find("owner.id", owner.id).firstResult();
        var species = data.species("Pinx" + UUID.randomUUID().toString().substring(0, 6).toLowerCase() + " sp");
        Photo photo = data.photo(col, owner, species, "France", "", OffsetDateTime.now());
        AppUser other = data.user("pinother");

        given().cookie("speciarium_session", TestData.login(other)).put("/api/photos/" + photo.id + "/pin")
            .then().statusCode(403);
    }
}
