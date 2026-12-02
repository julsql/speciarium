package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

@QuarkusTest
class AuthResourceTest {

    @Test
    void signup_cree_compte_collection_et_token_de_partage() {
        given().contentType(ContentType.JSON)
            .body(Map.of("username", "nouvelle", "email", "nouvelle@test.local", "password", "motdepasse123"))
            .post("/api/auth/signup")
            .then().statusCode(200)
            .body("username", equalTo("nouvelle"))
            .cookie("speciarium_session");

        AppUser user = AppUser.findByUsername("nouvelle");
        assertNotNull(user.currentCollection);
        assertEquals("Collection de nouvelle", user.currentCollection.title);
        assertEquals(11, user.retrospectiveShareToken.length());
    }

    @Test
    void signup_refuse_un_pseudo_deja_pris() {
        Map<String, String> body = Map.of("username", "doublon", "email", "a@test.local", "password", "motdepasse123");
        given().contentType(ContentType.JSON).body(body).post("/api/auth/signup").then().statusCode(200);
        given().contentType(ContentType.JSON)
            .body(Map.of("username", "doublon", "email", "b@test.local", "password", "motdepasse123"))
            .post("/api/auth/signup")
            .then().statusCode(409).body("error", equalTo("username_taken"));
    }

    @Test
    void login_mauvais_mot_de_passe() {
        given().contentType(ContentType.JSON)
            .body(Map.of("username", "inconnu", "password", "x"))
            .post("/api/auth/login")
            .then().statusCode(401);
    }
}
