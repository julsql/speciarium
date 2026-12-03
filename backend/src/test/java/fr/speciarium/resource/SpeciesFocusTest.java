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
class SpeciesFocusTest {

    @Inject TestData data;

    @Test
    void focus_id_renvoie_la_page_contenant_l_espece() {
        AppUser user = data.user("focus");
        Collection col = Collection.<Collection>find("owner.id", user.id).firstResult();
        String prefix = "Focus" + UUID.randomUUID().toString().substring(0, 6).toLowerCase();
        Long[] ids = new Long[3];
        for (int i = 0; i < 3; i++) {
            var species = data.species(prefix + " sp" + (char) ('a' + i));
            data.photo(col, user, species, "France", "", OffsetDateTime.now());
            ids[i] = species.id;
        }
        String cookie = TestData.login(user);

        // Tri par nom latin, 1 espèce par page : la 3e espèce est en page 3.
        given().cookie("speciarium_session", cookie)
            .queryParam("collection_id", col.id).queryParam("per_page", 1)
            .queryParam("focus_id", ids[2])
            .get("/api/species").then().statusCode(200)
            .body("page", equalTo(3))
            .body("items[0].specieId", equalTo(ids[2].intValue()));

        // Espèce absente du résultat : la page demandée est conservée.
        given().cookie("speciarium_session", cookie)
            .queryParam("collection_id", col.id).queryParam("per_page", 1)
            .queryParam("page", 2).queryParam("focus_id", -1)
            .get("/api/species").then().statusCode(200)
            .body("page", equalTo(2));
    }

    @Test
    void all_renvoie_toutes_les_photos_et_especes_sans_plafond() {
        AppUser user = data.user("all");
        Collection col = Collection.<Collection>find("owner.id", user.id).firstResult();
        String prefix = "All" + UUID.randomUUID().toString().substring(0, 6).toLowerCase();
        for (int i = 0; i < 205; i++) {
            var species = data.species(prefix + " sp" + i);
            data.photo(col, user, species, "France", "", OffsetDateTime.now());
            if (i < 300 - 205) data.photo(col, user, species, "France", "", OffsetDateTime.now());
        }
        String cookie = TestData.login(user);

        // 205 espèces > plafond de 200 par page
        given().cookie("speciarium_session", cookie)
            .queryParam("collection_id", col.id).queryParam("all", true)
            .get("/api/species").then().statusCode(200)
            .body("total", equalTo(205)).body("items.size()", equalTo(205));

        // 300 photos, per_page ignoré
        given().cookie("speciarium_session", cookie)
            .queryParam("collection_id", col.id).queryParam("all", true).queryParam("per_page", 10)
            .get("/api/photos").then().statusCode(200)
            .body("total", equalTo(300)).body("items.size()", equalTo(300));
    }
}
