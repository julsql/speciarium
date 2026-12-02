package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.Photo;
import fr.speciarium.support.TestData;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;

@QuarkusTest
class PhotoHashResourceTest {

    @Inject TestData data;

    @Test
    void hashes_d_une_collection_explicite_proprietaire_ou_membre() {
        AppUser owner = data.user("hash-proprio");
        AppUser member = data.user("hash-membre");
        AppUser stranger = data.user("hash-intrus");
        Collection other = data.collection(owner, "Seconde");
        data.share(other, member);
        Photo p = data.photo(other, owner, data.species("Lynx lynx"), "France", "", OffsetDateTime.now());
        String key = p.uploadAction.uploadId + ".jpg:" + p.hash;

        // la collection active du propriétaire n'est pas `other` : le paramètre prime
        given().cookie("speciarium_session", TestData.login(owner))
            .get("/api/photos/hash?collection_id=" + other.id)
            .then().statusCode(200).body("keys", contains(key));
        given().cookie("speciarium_session", TestData.login(owner))
            .get("/api/photos/hash")
            .then().statusCode(200).body("keys", empty());
        given().cookie("speciarium_session", TestData.login(member))
            .get("/api/photos/hash?collection_id=" + other.id)
            .then().statusCode(200).body("keys", contains(key));
        given().cookie("speciarium_session", TestData.login(stranger))
            .get("/api/photos/hash?collection_id=" + other.id)
            .then().statusCode(403);
    }
}
