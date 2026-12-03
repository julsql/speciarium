package fr.speciarium.retrospective;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.Species;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

@QuarkusTest
class RetrospectiveResourceTest {

    @Inject TestData data;

    private static OffsetDateTime thisYear(int month, int day) {
        int year = RetrospectivePeriod.year(RetrospectivePeriod.today());
        return OffsetDateTime.of(year, month, day, 12, 0, 0, 0, RetrospectivePeriod.start(year).getOffset());
    }

    @Test
    void retrospective_personnelle_avec_stats_et_jeton() {
        AppUser user = data.user("recap");
        Collection c = user.currentCollection;
        Species fox = data.species("Vulpes vulpes", "Vulpes", "Canidae", "Carnivora", "Mammalia", "Animalia");
        Species robin = data.species("Erithacus rubecula", "Erithacus", "Muscicapidae", "Passeriformes", "Aves", "Animalia");
        // Trois semaines consécutives (7 jours d'écart), puis une isolée en mai.
        data.photo(c, user, fox, "France", "Provence", thisYear(3, 2));
        data.photo(c, user, fox, "France", "Provence", thisYear(3, 9));
        data.photo(c, user, robin, "France", "", thisYear(3, 16));
        data.photo(c, user, robin, "Grèce", "Crète", thisYear(5, 10));
        // Hors fenêtre : année précédente.
        data.photo(c, user, robin, "France", "", thisYear(6, 1).minusYears(1));

        given().cookie("speciarium_session", TestData.login(user))
            .get("/api/retrospective")
            .then().statusCode(200)
            .header("X-Robots-Tag", "noindex, nofollow")
            .body("totalPhotos", equalTo(4))
            .body("longestStreak", equalTo(3))
            .body("topLocations[0].locationName", equalTo("Provence"))
            .body("topLocations[0].count", equalTo(2))
            .body("topLocations.locationName", hasItems("France", "Crète"))
            .body("topClasses.className", contains("Aves", "Mammalia"))
            .body("photosPerMonth", hasSize(12))
            .body("photosPerMonth[2].count", equalTo(3))
            .body("shareToken", equalTo(AppUser.<AppUser>findById(user.id).retrospectiveShareToken));
    }

    @Test
    void paire_parfaite_parmi_les_membres_des_collections_partagees() {
        AppUser me = data.user("moi");
        AppUser friend = data.user("ami");
        AppUser stranger = data.user("inconnu");
        data.share(me.currentCollection, friend);
        Species fox = data.species("Vulpes vulpes", "Vulpes", "Canidae", "Carnivora", "Mammalia", "Animalia");
        data.photo(me.currentCollection, me, fox, "France", "Provence", thisYear(2, 1));
        data.photo(me.currentCollection, friend, fox, "France", "Alsace", thisYear(2, 2));
        data.photo(stranger.currentCollection, stranger, fox, "France", "Provence", thisYear(2, 3));

        given().cookie("speciarium_session", TestData.login(me))
            .get("/api/retrospective")
            .then().statusCode(200)
            .body("topCommonUser.username", equalTo(friend.username))
            .body("topCommonUser.commonSpeciesCount", equalTo(1))
            .body("topCommonUser.commonCountriesCount", equalTo(1));
    }

    @Test
    void page_partagee_publique_sans_jeton() {
        AppUser user = data.user("partage");
        String token = AppUser.<AppUser>findById(user.id).retrospectiveShareToken;

        given().get("/api/retrospective/shared/" + token)
            .then().statusCode(200)
            .header("Referrer-Policy", "no-referrer")
            .body("username", equalTo(user.username))
            .body("shareToken", nullValue());
    }

    @Test
    void jeton_inconnu_404() {
        given().get("/api/retrospective/shared/inexistant").then().statusCode(404);
        given().get("/api/retrospective/shared/pas%20valide").then().statusCode(404);
    }

    @Test
    void regeneration_invalide_l_ancien_lien() {
        AppUser user = data.user("regen");
        String old = AppUser.<AppUser>findById(user.id).retrospectiveShareToken;

        String fresh = given().cookie("speciarium_session", TestData.login(user))
            .post("/api/retrospective/regenerate")
            .then().statusCode(200).extract().path("shareToken");

        given().get("/api/retrospective/shared/" + old).then().statusCode(404);
        given().get("/api/retrospective/shared/" + fresh).then().statusCode(200);
    }

    @Test
    void regeneration_interdite_au_compte_temoin() {
        AppUser demo = data.demoUser();
        given().cookie("speciarium_session", TestData.login(demo))
            .post("/api/retrospective/regenerate")
            .then().statusCode(403);
    }

    @Test
    void retrospective_personnelle_exige_une_session() {
        given().get("/api/retrospective").then().statusCode(401);
    }

    @Test
    void saison_publique() {
        given().get("/api/retrospective/season").then().statusCode(200)
            .body("year", notNullValue()).body("inSeason", notNullValue());
    }
}
