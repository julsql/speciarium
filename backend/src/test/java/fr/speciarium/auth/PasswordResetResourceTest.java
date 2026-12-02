package fr.speciarium.auth;

import fr.speciarium.model.AppUser;
import fr.speciarium.support.TestData;
import io.quarkus.mailer.Mail;
import io.quarkus.mailer.MockMailbox;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import jakarta.inject.Inject;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
class PasswordResetResourceTest {

    private static final Pattern LINK = Pattern.compile("/reset-password/([^/\\s]+)/([^/\\s]+)");

    @Inject MockMailbox mailbox;
    @Inject TestData data;

    @BeforeEach
    void clear() {
        mailbox.clear();
    }

    private String[] requestLink(AppUser user) {
        given().contentType(ContentType.JSON).body(Map.of("email", user.email.toUpperCase()))
            .post("/api/auth/password-reset").then().statusCode(204);
        List<Mail> mails = mailbox.getMailsSentTo(user.email);
        assertEquals(1, mails.size());
        assertEquals("Réinitialisation de votre mot de passe Speciarium", mails.get(0).getSubject());
        assertTrue(mails.get(0).getText().startsWith("Bonjour " + user.username + ","));
        Matcher m = LINK.matcher(mails.get(0).getText());
        assertTrue(m.find());
        return new String[]{m.group(1), m.group(2)};
    }

    @Test
    void parcours_complet() {
        AppUser user = data.user("oubli");
        String[] link = requestLink(user);
        String path = "/api/auth/password-reset/" + link[0] + "/" + link[1];

        given().get(path).then().statusCode(204);
        given().contentType(ContentType.JSON)
            .body(Map.of("password", "nouveau-secret-42", "confirmation", "nouveau-secret-42"))
            .post(path).then().statusCode(204);

        // Connexion avec le nouveau mot de passe ; le lien est désormais invalide.
        given().contentType(ContentType.JSON)
            .body(Map.of("username", user.username, "password", "nouveau-secret-42"))
            .post("/api/auth/login").then().statusCode(200);
        given().get(path).then().statusCode(400);
    }

    @Test
    void email_inconnu_meme_reponse_sans_envoi() {
        given().contentType(ContentType.JSON).body(Map.of("email", "personne@test.local"))
            .post("/api/auth/password-reset").then().statusCode(204);
        assertEquals(0, mailbox.getTotalMessagesSent());
    }

    @Test
    void confirmation_differente_ou_mot_de_passe_faible() {
        AppUser user = data.user("faible");
        String[] link = requestLink(user);
        String path = "/api/auth/password-reset/" + link[0] + "/" + link[1];

        given().contentType(ContentType.JSON).body(Map.of("password", "abcdefghij", "confirmation", "autre"))
            .post(path).then().statusCode(400)
            .body("error", equalTo("Les deux mots de passe ne correspondent pas."));
        given().contentType(ContentType.JSON).body(Map.of("password", "12345678", "confirmation", "12345678"))
            .post(path).then().statusCode(400)
            .body("error", equalTo("Ce mot de passe est entièrement numérique."));
    }

    @Test
    void lien_falsifie() {
        given().get("/api/auth/password-reset/MQ/abc-def").then().statusCode(400);
        given().get("/api/auth/password-reset/%25%25/abc-def").then().statusCode(400);
    }

    @Test
    void pas_de_reinitialisation_pour_le_compte_temoin() {
        AppUser demo = data.demoUser();
        given().contentType(ContentType.JSON).body(Map.of("email", demo.email))
            .post("/api/auth/password-reset").then().statusCode(204);
        assertEquals(0, mailbox.getTotalMessagesSent());
    }
}
