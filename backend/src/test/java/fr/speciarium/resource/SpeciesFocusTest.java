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

    @Test
    void tri_par_colonne_multivaluee_et_par_annee() {
        AppUser user = data.user("sort");
        Collection col = Collection.<Collection>find("owner.id", user.id).firstResult();
        String prefix = "Sort" + UUID.randomUUID().toString().substring(0, 6).toLowerCase();
        var a = data.species(prefix + " a");
        var b = data.species(prefix + " b");
        data.photo(col, user, a, "Japon", "", OffsetDateTime.now());
        data.photo(col, user, b, "Brésil", "", OffsetDateTime.now());
        data.photo(col, user, b, "Kenya", "", OffsetDateTime.now());
        String cookie = TestData.login(user);

        // pays croissant : plus petit pays de chaque espèce (Brésil < Japon)
        given().cookie("speciarium_session", cookie)
            .queryParam("collection_id", col.id).queryParam("sort", "country").queryParam("direction", "asc")
            .get("/api/species").then().statusCode(200)
            .body("items[0].specieId", equalTo(b.id.intValue()));
        // pays décroissant : plus grand pays (Kenya > Japon)
        given().cookie("speciarium_session", cookie)
            .queryParam("collection_id", col.id).queryParam("sort", "country").queryParam("direction", "desc")
            .get("/api/species").then().statusCode(200)
            .body("items[0].specieId", equalTo(b.id.intValue()));
        // tris sur agrégats : plus d'erreur SQL
        for (String sort : new String[] {"min_year", "date", "continent", "region", "number_picture"}) {
            given().cookie("speciarium_session", cookie)
                .queryParam("collection_id", col.id).queryParam("sort", sort).queryParam("direction", "desc")
                .get("/api/species").then().statusCode(200).body("total", equalTo(2));
        }
    }

    @Test
    void tri_par_commentaire_vide_apres_z() {
        AppUser user = data.user("sortcom");
        Collection col = Collection.<Collection>find("owner.id", user.id).firstResult();
        String prefix = "Com" + UUID.randomUUID().toString().substring(0, 6).toLowerCase();
        var sans = data.species(prefix + " a");
        var avec = data.species(prefix + " b");
        data.photo(col, user, sans, "France", "", OffsetDateTime.now());
        var p = data.photo(col, user, avec, "France", "", OffsetDateTime.now());
        data.setDetails(p.id, "au nid");
        String cookie = TestData.login(user);

        // Vide = après Z : commentées d'abord en croissant, sans commentaire d'abord en décroissant
        given().cookie("speciarium_session", cookie)
            .queryParam("collection_id", col.id).queryParam("sort", "comments").queryParam("direction", "asc")
            .get("/api/species").then().statusCode(200)
            .body("items[0].specieId", equalTo(avec.id.intValue()));
        given().cookie("speciarium_session", cookie)
            .queryParam("collection_id", col.id).queryParam("sort", "comments").queryParam("direction", "desc")
            .get("/api/species").then().statusCode(200)
            .body("items[0].specieId", equalTo(sans.id.intValue()));
    }

    @Test
    void grouper_par_pays_total_en_especes_distinctes() {
        AppUser user = data.user("grptot");
        Collection col = Collection.<Collection>find("owner.id", user.id).firstResult();
        String prefix = "Grp" + UUID.randomUUID().toString().substring(0, 6).toLowerCase();
        var a = data.species(prefix + " a");
        var b = data.species(prefix + " b");
        data.photo(col, user, a, "France", "", OffsetDateTime.now());
        data.photo(col, user, a, "Espagne", "", OffsetDateTime.now());
        data.photo(col, user, b, "France", "", OffsetDateTime.now());
        String cookie = TestData.login(user);

        // France : 2 espèces, Espagne : 1 → somme 3, mais 2 espèces distinctes
        given().cookie("speciarium_session", cookie).queryParam("by", "Pays")
            .queryParam("latin_name", prefix)
            .get("/api/species/grouped").then().statusCode(200)
            .body("columns[0].total", equalTo(2))
            .body("rows.size()", equalTo(2));
        // Par espèce : le total compte les photos
        given().cookie("speciarium_session", cookie).queryParam("by", "Espèce")
            .queryParam("latin_name", prefix)
            .get("/api/species/grouped").then().statusCode(200)
            .body("columns[0].total", equalTo(3));
    }

    @Test
    void grouper_par_pays_en_photos() {
        AppUser user = data.user("grpph");
        Collection col = Collection.<Collection>find("owner.id", user.id).firstResult();
        String prefix = "Gph" + UUID.randomUUID().toString().substring(0, 6).toLowerCase();
        var a = data.species(prefix + " a");
        data.photo(col, user, a, "France", "", OffsetDateTime.now());
        data.photo(col, user, a, "France", "", OffsetDateTime.now());
        data.photo(col, user, a, "Espagne", "", OffsetDateTime.now());
        String cookie = TestData.login(user);

        given().cookie("speciarium_session", cookie).queryParam("by", "Pays").queryParam("count", "photos")
            .queryParam("latin_name", prefix)
            .get("/api/species/grouped").then().statusCode(200)
            .body("columns[0].total", equalTo(3))
            .body("rows.find { it.name == 'France' }.collection_" + col.id, equalTo(2));
    }

    @Test
    void filtre_par_embranchement() {
        AppUser user = data.user("phy");
        Collection col = Collection.<Collection>find("owner.id", user.id).firstResult();
        String prefix = "Phy" + UUID.randomUUID().toString().substring(0, 6).toLowerCase();
        var oiseau = data.species(prefix + " a");
        var insecte = data.species(prefix + " b");
        data.setPhylum(oiseau.id, "Chordata");
        data.setPhylum(insecte.id, "Arthropoda");
        data.photo(col, user, oiseau, "France", "", OffsetDateTime.now());
        data.photo(col, user, insecte, "France", "", OffsetDateTime.now());
        String cookie = TestData.login(user);

        given().cookie("speciarium_session", cookie).queryParam("phylum", "Chordata")
            .get("/api/species").then().statusCode(200)
            .body("total", equalTo(1)).body("items[0].specieId", equalTo(oiseau.id.intValue()));
        given().cookie("speciarium_session", cookie).queryParam("phylum", "Arthropoda").queryParam("all", true)
            .get("/api/photos").then().statusCode(200).body("total", equalTo(1));
        given().cookie("speciarium_session", cookie).queryParam("field", "phylum")
            .get("/api/filter-options").then().statusCode(200)
            .body("options", org.hamcrest.Matchers.hasItems("Arthropoda", "Chordata"));
    }

    @Test
    void filtre_non_renseigne() {
        AppUser user = data.user("vide");
        Collection col = Collection.<Collection>find("owner.id", user.id).firstResult();
        String prefix = "Vid" + UUID.randomUUID().toString().substring(0, 6).toLowerCase();
        var classee = data.species(prefix + " a");
        var sansEmbranchement = data.species(prefix + " b");
        data.setPhylum(classee.id, "Chordata");
        data.photo(col, user, classee, "France", "Bretagne", OffsetDateTime.now());
        data.photo(col, user, sansEmbranchement, "France", "", OffsetDateTime.now());
        String cookie = TestData.login(user);

        // Embranchement vide
        given().cookie("speciarium_session", cookie).queryParam("phylum", "__empty__")
            .get("/api/species").then().statusCode(200)
            .body("total", equalTo(1)).body("items[0].specieId", equalTo(sansEmbranchement.id.intValue()));
        given().cookie("speciarium_session", cookie).queryParam("phylum", "__empty__").queryParam("all", true)
            .get("/api/photos").then().statusCode(200).body("total", equalTo(1));
        // Région vide, et options : « vide » proposé seulement s'il existe
        given().cookie("speciarium_session", cookie).queryParam("region", "__empty__")
            .get("/api/species").then().body("total", equalTo(1));
        given().cookie("speciarium_session", cookie).queryParam("field", "phylum")
            .get("/api/filter-options").then().statusCode(200)
            .body("options", equalTo(java.util.List.of("Chordata"))).body("hasEmpty", equalTo(true));
        given().cookie("speciarium_session", cookie).queryParam("field", "country")
            .get("/api/filter-options").then().body("hasEmpty", equalTo(false));
        // Année : valeur spéciale acceptée (plus de 404 sur un entier attendu)
        given().cookie("speciarium_session", cookie).queryParam("year", "__empty__")
            .get("/api/species").then().statusCode(200);
    }

    @Test
    void tri_embranchement_vide_apres_z() {
        AppUser user = data.user("trivide");
        Collection col = Collection.<Collection>find("owner.id", user.id).firstResult();
        String prefix = "Tvi" + UUID.randomUUID().toString().substring(0, 6).toLowerCase();
        var a = data.species(prefix + " a");
        var vide = data.species(prefix + " b");
        data.setPhylum(a.id, "Chordata");
        data.photo(col, user, a, "France", "", OffsetDateTime.now());
        data.photo(col, user, vide, "France", "", OffsetDateTime.now());
        String cookie = TestData.login(user);

        given().cookie("speciarium_session", cookie).queryParam("collection_id", col.id)
            .queryParam("sort", "phylum").queryParam("direction", "asc")
            .get("/api/species").then().body("items[0].specieId", equalTo(a.id.intValue()))
            .body("items[1].specieId", equalTo(vide.id.intValue()));
        given().cookie("speciarium_session", cookie).queryParam("collection_id", col.id)
            .queryParam("sort", "phylum").queryParam("direction", "desc")
            .get("/api/species").then().body("items[0].specieId", equalTo(vide.id.intValue()));
    }
}
