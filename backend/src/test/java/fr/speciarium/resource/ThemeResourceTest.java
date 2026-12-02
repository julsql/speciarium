package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Theme;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

@QuarkusTest
class ThemeResourceTest {

    @Inject TestData data;

    @BeforeEach
    @Transactional
    void themes() {
        // Données de référence créées par les migrations Django (0002, 0013).
        for (String[] t : new String[][]{
            {"default", "Thème encyclopédique", "main-old"},
            {"modern", "Thème moderne", "main-modern"},
            {"dark", "Thème sombre", "main-old"}}) {
            if (Theme.count("name", t[0]) == 0) {
                Theme theme = new Theme();
                theme.name = t[0];
                theme.description = t[1];
                theme.sheet = t[2];
                theme.persist();
            }
        }
    }

    @Test
    void ancien_theme_modern_masque_et_traite_comme_clair() {
        AppUser user = data.user("theme-modern");
        data.setTheme(user, "modern");
        String cookie = TestData.login(user);

        given().cookie("speciarium_session", cookie).get("/api/themes").then().statusCode(200)
            .body("name", contains("default", "dark"))
            .body("find { it.name == 'default' }.active", equalTo(true));
        given().cookie("speciarium_session", cookie).get("/api/auth/me").then()
            .body("themeName", equalTo("default"));
    }

    @Test
    void choix_du_theme_sombre() {
        AppUser user = data.user("theme-dark");
        String cookie = TestData.login(user);
        Long dark = Theme.<Theme>find("name", "dark").firstResult().id;
        Long modern = Theme.<Theme>find("name", "modern").firstResult().id;

        given().cookie("speciarium_session", cookie).post("/api/themes/" + modern + "/select").then().statusCode(404);
        given().cookie("speciarium_session", cookie).post("/api/themes/" + dark + "/select").then().statusCode(204);
        given().cookie("speciarium_session", cookie).get("/api/auth/me").then().body("themeName", equalTo("dark"));
    }
}
