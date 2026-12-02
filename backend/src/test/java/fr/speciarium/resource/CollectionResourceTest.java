package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.CollectionAccount;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import io.restassured.specification.RequestSpecification;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
class CollectionResourceTest {

    @Inject TestData data;

    private static RequestSpecification as(AppUser user) {
        return given().cookie("speciarium_session", TestData.login(user)).contentType(ContentType.JSON);
    }

    @Test
    void creation_titre_requis_et_unique_par_proprietaire() {
        AppUser user = data.user("crea");
        as(user).body(Map.of("title", "  Oiseaux  ")).post("/api/collections")
            .then().statusCode(201).body("title", equalTo("Oiseaux"));
        as(user).body(Map.of("title", "Oiseaux")).post("/api/collections")
            .then().statusCode(409).body("message", equalTo("Vous avez déjà une collection avec ce titre."));
        as(user).body(Map.of("title", "   ")).post("/api/collections")
            .then().statusCode(400).body("message", equalTo("Le titre est requis."));
    }

    @Test
    void compte_temoin_en_lecture_seule() {
        AppUser demo = data.demoUser();
        as(demo).body(Map.of("title", "x")).post("/api/collections").then().statusCode(403)
            .body("message", equalTo("Action non autorisée pour l'utilisateur témoin."));
        as(demo).body(Map.of("title", "y")).patch("/api/collections/" + demo.currentCollection.id)
            .then().statusCode(403);
        as(demo).body(Map.of("username", "nouveau")).patch("/api/profile/username").then().statusCode(403);
    }

    @Test
    void renommage_reserve_au_proprietaire() {
        AppUser owner = data.user("proprio");
        AppUser viewer = data.user("spectateur");
        data.share(owner.currentCollection, viewer);
        Long id = owner.currentCollection.id;

        as(viewer).body(Map.of("title", "Piratée")).patch("/api/collections/" + id).then().statusCode(403);
        as(owner).body(Map.of("title", "Renommée")).patch("/api/collections/" + id)
            .then().statusCode(200).body("title", equalTo("Renommée"));
    }

    @Test
    void partage_reserve_au_proprietaire_et_sans_doublon() {
        AppUser owner = data.user("partageur");
        AppUser friend = data.user("invite");
        AppUser intruder = data.user("intrus");
        Long id = owner.currentCollection.id;
        data.share(owner.currentCollection, intruder);

        as(intruder).body(Map.of("collectionId", id, "username", intruder.username + "x"))
            .post("/api/collections/share").then().statusCode(403);
        as(owner).body(Map.of("collectionId", id, "username", "inconnu-total"))
            .post("/api/collections/share").then().statusCode(404).body("message", equalTo("Utilisateur inexistant"));
        as(owner).body(Map.of("collectionId", id, "username", friend.username))
            .post("/api/collections/share").then().statusCode(204);
        as(owner).body(Map.of("collectionId", id, "username", friend.username))
            .post("/api/collections/share").then().statusCode(409);

        as(owner).get("/api/collections").then().statusCode(200)
            .body("find { it.id == " + id + " }.members", containsInAnyOrder(friend.username, intruder.username));
        // Un spectateur ne voit pas la liste des membres.
        as(friend).get("/api/collections").then()
            .body("find { it.id == " + id + " }.members", empty());
    }

    @Test
    void retrait_d_un_spectateur() {
        AppUser owner = data.user("retireur");
        AppUser viewer = data.user("retire");
        data.share(owner.currentCollection, viewer);
        Long id = owner.currentCollection.id;
        as(viewer).post("/api/collections/" + id + "/select").then().statusCode(204);

        as(owner).delete("/api/collections/" + id + "/members/" + viewer.username).then().statusCode(204);
        assertEquals(0, CollectionAccount.count("collection.id = ?1 and user.id = ?2", id, viewer.id));
        assertNull(AppUser.<AppUser>findById(viewer.id).currentCollection);
        as(owner).delete("/api/collections/" + id + "/members/" + owner.username).then().statusCode(400);
    }

    @Test
    void suppression_refusee_si_photos_ou_derniere_collection() {
        AppUser owner = data.user("suppr");
        Collection only = owner.currentCollection;
        as(owner).delete("/api/collections/" + only.id).then().statusCode(400)
            .body("message", equalTo("Impossible de supprimer : c'est votre seule collection."));

        Collection second = data.collection(owner, "Seconde");
        data.photo(second, owner, data.species("Vulpes vulpes"), "France", "", OffsetDateTime.now());
        as(owner).delete("/api/collections/" + second.id).then().statusCode(400)
            .body("message", equalTo("Impossible de supprimer : la collection contient des photos."));
    }

    @Test
    void suppression_bascule_la_collection_courante() {
        AppUser owner = data.user("bascule");
        AppUser viewer = data.user("bascule-vue");
        Collection first = owner.currentCollection;
        Collection second = data.collection(owner, "À supprimer");
        data.share(second, viewer);
        as(owner).post("/api/collections/" + second.id + "/select").then().statusCode(204);
        as(viewer).post("/api/collections/" + second.id + "/select").then().statusCode(204);

        as(owner).delete("/api/collections/" + second.id).then().statusCode(204);
        assertNull(Collection.findById(second.id));
        assertEquals(first.id, AppUser.<AppUser>findById(owner.id).currentCollection.id);
        assertNull(AppUser.<AppUser>findById(viewer.id).currentCollection);
    }

    @Test
    void liste_collections_possedees_d_abord() {
        AppUser me = data.user("ordre");
        AppUser other = data.user("autre");
        data.share(other.currentCollection, me);
        as(me).get("/api/collections").then().statusCode(200)
            .body("size()", equalTo(2))
            .body("[0].ownerId", equalTo(me.id.intValue()));
    }
}
