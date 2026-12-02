package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

/** Utilisateur sans aucune collection (données historiques) : listes vides, pas d'erreur. */
@QuarkusTest
class UserWithoutCollectionTest {

    @Inject TestData data;

    @Test
    void listes_vides_sans_erreur() {
        AppUser user = orphanViaData();
        String cookie = TestData.login(user);
        given().cookie("speciarium_session", cookie).get("/api/photos").then().statusCode(200).body("total", equalTo(0));
        given().cookie("speciarium_session", cookie).get("/api/photos/hash").then().statusCode(200);
        given().cookie("speciarium_session", cookie).get("/api/species").then().statusCode(200);
        given().cookie("speciarium_session", cookie).get("/api/collections").then().statusCode(200);
    }

    private AppUser orphanViaData() {
        return data.withoutCollections(data.user("orphelin"));
    }
}
