package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.util.UUID;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

@QuarkusTest
class TextSearchTest {

    @Inject TestData data;

    @Test
    void recherche_insensible_aux_accents_sur_especes_et_photos() {
        AppUser user = data.user("search");
        Collection col = Collection.<Collection>find("owner.id", user.id).firstResult();
        String tag = UUID.randomUUID().toString().substring(0, 6).toLowerCase();
        var target = data.species("Sciurus" + tag + " vulgaris");
        var other = data.species("Turdus" + tag + " merula");
        data.photo(col, user, target, "Amérique", "Québec", OffsetDateTime.now());
        data.photo(col, user, other, "France", "Bretagne", OffsetDateTime.now());
        String cookie = TestData.login(user);

        // « amerique » (sans accent) trouve « Amérique » ; « QUEBEC » trouve « Québec »
        for (String q : new String[] {"amerique", "QUEBEC", "sciurus" + tag}) {
            given().cookie("speciarium_session", cookie).queryParam("search", q)
                .get("/api/species").then().statusCode(200)
                .body("total", equalTo(1)).body("items[0].specieId", equalTo(target.id.intValue()));
            given().cookie("speciarium_session", cookie).queryParam("search", q).queryParam("all", true)
                .get("/api/photos").then().statusCode(200)
                .body("total", equalTo(1));
        }

        // Filtre nom latin, sur les deux listes
        given().cookie("speciarium_session", cookie).queryParam("latin_name", "turdus" + tag)
            .get("/api/species").then().body("total", equalTo(1))
            .body("items[0].specieId", equalTo(other.id.intValue()));
        given().cookie("speciarium_session", cookie).queryParam("latin_name", "turdus" + tag).queryParam("all", true)
            .get("/api/photos").then().body("total", equalTo(1));
    }
}
