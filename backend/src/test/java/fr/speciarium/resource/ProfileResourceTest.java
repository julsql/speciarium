package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.Photo;
import fr.speciarium.model.UploadAction;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
class ProfileResourceTest {

    @Inject TestData data;

    @Test
    void changements_de_profil_persistes() {
        AppUser user = data.user("profil");
        String cookie = TestData.login(user);
        String newName = user.username + "-bis";

        given().cookie("speciarium_session", cookie).contentType(ContentType.JSON)
            .body(Map.of("username", newName)).patch("/api/profile/username").then().statusCode(200);
        given().cookie("speciarium_session", cookie).contentType(ContentType.JSON)
            .body(Map.of("oldPassword", TestData.PASSWORD, "newPassword", "12345678"))
            .patch("/api/profile/password").then().statusCode(400).body("error", equalTo("weak_password"));
        given().cookie("speciarium_session", cookie).contentType(ContentType.JSON)
            .body(Map.of("oldPassword", TestData.PASSWORD, "newPassword", "herisson-des-bois"))
            .patch("/api/profile/password").then().statusCode(204);

        assertEquals(newName, AppUser.<AppUser>findById(user.id).username);
        given().contentType(ContentType.JSON).body(Map.of("username", newName, "password", "herisson-des-bois"))
            .post("/api/auth/login").then().statusCode(200);
    }

    @Test
    void suppression_de_compte_mauvais_mot_de_passe() {
        AppUser user = data.user("garde");
        given().cookie("speciarium_session", TestData.login(user)).contentType(ContentType.JSON)
            .body(Map.of("password", "faux")).post("/api/profile/delete")
            .then().statusCode(400).body("message", equalTo("Mot de passe incorrect. Le compte n'a pas été supprimé."));
        assertNotNull(AppUser.findById(user.id));
    }

    @Test
    void suppression_de_compte_en_cascade() {
        AppUser user = data.user("depart");
        AppUser friend = data.user("reste");
        Collection mine = user.currentCollection;
        data.share(mine, friend);
        data.share(friend.currentCollection, user);
        data.photo(mine, user, data.species("Lynx lynx"), "France", "Jura", OffsetDateTime.now());
        given().cookie("speciarium_session", TestData.login(friend)).post("/api/collections/" + mine.id + "/select")
            .then().statusCode(204);

        given().cookie("speciarium_session", TestData.login(user)).contentType(ContentType.JSON)
            .body(Map.of("password", TestData.PASSWORD)).post("/api/profile/delete").then().statusCode(204);

        assertNull(AppUser.findById(user.id));
        assertNull(Collection.findById(mine.id));
        assertEquals(0, Photo.count("collection.id", mine.id));
        assertEquals(0, UploadAction.count("user.id", user.id));
        assertNull(AppUser.<AppUser>findById(friend.id).currentCollection);
        assertNotNull(Collection.findById(friend.currentCollection.id));
    }
}
