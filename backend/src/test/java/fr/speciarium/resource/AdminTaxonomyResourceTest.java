package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;

@QuarkusTest
class AdminTaxonomyResourceTest {

    @Inject TestData data;

    @Test
    void reserve_aux_superutilisateurs() {
        AppUser user = data.user("notadmin");
        String cookie = TestData.login(user);
        given().cookie("speciarium_session", cookie).post("/api/admin/taxonomy/phylum").then().statusCode(403);
        given().cookie("speciarium_session", cookie).get("/api/admin/taxonomy/phylum").then().statusCode(403);
        given().post("/api/admin/taxonomy/phylum").then().statusCode(401);
    }
}
