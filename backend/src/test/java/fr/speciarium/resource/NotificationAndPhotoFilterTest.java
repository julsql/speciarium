package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Photo;
import fr.speciarium.model.UploadSeen;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.assertEquals;

@QuarkusTest
class NotificationAndPhotoFilterTest {

    @Inject TestData data;

    @Test
    void notifications_des_uploads_des_autres_membres() {
        AppUser owner = data.user("notif-proprio");
        AppUser viewer = data.user("notif-vue");
        AppUser stranger = data.user("notif-inconnu");
        data.share(owner.currentCollection, viewer);
        Photo p = data.photo(owner.currentCollection, owner, data.species("Lynx lynx"), "France", "", OffsetDateTime.now());
        String uploadId = p.uploadAction.uploadId.toString();

        given().cookie("speciarium_session", TestData.login(viewer)).get("/api/notifications")
            .then().statusCode(200)
            .body("uploadId", hasItem(uploadId))
            .body("find { it.uploadId == '" + uploadId + "' }.seen", equalTo(false));
        // Pas de notification pour ses propres uploads.
        given().cookie("speciarium_session", TestData.login(owner)).get("/api/notifications")
            .then().body("uploadId", not(hasItem(uploadId)));

        // Un non-membre ne peut pas marquer l'upload comme vu.
        given().cookie("speciarium_session", TestData.login(stranger))
            .post("/api/notifications/" + uploadId + "/seen").then().statusCode(404);

        String cookie = TestData.login(viewer);
        given().cookie("speciarium_session", cookie).post("/api/notifications/" + uploadId + "/seen").then().statusCode(204);
        given().cookie("speciarium_session", cookie).post("/api/notifications/" + uploadId + "/seen").then().statusCode(204);
        assertEquals(1, UploadSeen.count("upload.uploadId = ?1 and user.id = ?2", p.uploadAction.uploadId, viewer.id));
    }

    @Test
    void notifications_non_vues_en_tete_et_limitees_a_3_mois() {
        AppUser owner = data.user("notif-tri-proprio");
        AppUser viewer = data.user("notif-tri-vue");
        data.share(owner.currentCollection, viewer);
        OffsetDateTime now = OffsetDateTime.now();
        String seen = upload(owner, now.minusDays(1));
        String recent = upload(owner, now.minusDays(2));
        String older = upload(owner, now.minusMonths(2));
        upload(owner, now.minusMonths(3).minusDays(1));
        String cookie = TestData.login(viewer);
        given().cookie("speciarium_session", cookie).post("/api/notifications/" + seen + "/seen").then().statusCode(204);

        given().cookie("speciarium_session", cookie).get("/api/notifications")
            .then().statusCode(200).body("uploadId", contains(recent, older, seen));
    }

    private String upload(AppUser owner, OffsetDateTime createdAt) {
        return data.uploadAction(owner.currentCollection, owner, createdAt, "done").uploadId.toString();
    }

    @Test
    void filtre_photos_par_upload_et_par_classe() {
        AppUser owner = data.user("filtre");
        Photo fox = data.photo(owner.currentCollection, owner,
            data.species("Vulpes vulpes", "Vulpes", "Canidae", "Carnivora", "Mammalia", "Animalia"),
            "France", "", OffsetDateTime.now());
        data.photo(owner.currentCollection, owner,
            data.species("Erithacus rubecula", "Erithacus", "Muscicapidae", "Passeriformes", "Aves", "Animalia"),
            "France", "", OffsetDateTime.now());
        String cookie = TestData.login(owner);

        given().cookie("speciarium_session", cookie).queryParam("upload_action_id", fox.uploadAction.uploadId.toString())
            .get("/api/photos").then().statusCode(200).body("total", equalTo(1));
        given().cookie("speciarium_session", cookie).queryParam("class_field", "Aves")
            .get("/api/photos").then().statusCode(200).body("total", equalTo(1));
        given().cookie("speciarium_session", cookie).get("/api/photos").then().body("total", equalTo(2));
    }
}
