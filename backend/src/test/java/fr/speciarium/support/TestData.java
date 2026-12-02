package fr.speciarium.support;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.CollectionAccount;
import fr.speciarium.security.DjangoPasswordHasher;
import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

import java.util.Map;
import java.util.UUID;

/** Fabrique de données pour les tests d'intégration. */
@ApplicationScoped
public class TestData {

    public static final String PASSWORD = "motdepasse123";

    @Inject DjangoPasswordHasher hasher;

    @Transactional
    public AppUser user(String prefix) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        AppUser user = new AppUser();
        user.username = prefix + "-" + suffix;
        user.email = user.username + "@test.local";
        user.password = hasher.hash(PASSWORD);
        user.persist();
        Collection collection = collection(user, "Collection de " + user.username);
        user.currentCollection = collection;
        return user;
    }

    @Transactional
    public Collection collection(AppUser owner, String title) {
        AppUser managed = AppUser.findById(owner.id);
        Collection c = new Collection();
        c.title = title;
        c.owner = managed;
        c.persist();
        share(c, managed);
        return c;
    }

    @Transactional
    public void share(Collection collection, AppUser user) {
        CollectionAccount link = new CollectionAccount();
        link.collection = Collection.findById(collection.id);
        link.user = AppUser.findById(user.id);
        link.persist();
    }

    /** Ouvre une session et renvoie la valeur du cookie. */
    public static String login(AppUser user) {
        return RestAssured.given()
            .contentType(ContentType.JSON)
            .body(Map.of("username", user.username, "password", PASSWORD))
            .post("/api/auth/login")
            .then().statusCode(200)
            .extract().cookie("speciarium_session");
    }
}
