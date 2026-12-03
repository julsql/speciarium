package fr.speciarium.support;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.CollectionAccount;
import fr.speciarium.model.Photo;
import fr.speciarium.model.Species;
import fr.speciarium.model.UploadAction;
import fr.speciarium.security.DjangoPasswordHasher;
import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

import java.time.OffsetDateTime;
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
    public void setTheme(AppUser user, String themeName) {
        AppUser.<AppUser>findById(user.id).theme = fr.speciarium.model.Theme.find("name", themeName).firstResult();
    }

    @Transactional
    public UploadAction uploadAction(Collection collection, AppUser user,
                                     java.time.OffsetDateTime createdAt, String status) {
        UploadAction ua = new UploadAction();
        ua.uploadId = java.util.UUID.randomUUID();
        ua.collection = Collection.findById(collection.id);
        ua.user = AppUser.findById(user.id);
        ua.createdAt = createdAt;
        ua.status = status;
        ua.imagesUploaded = 1;
        ua.persist();
        return ua;
    }

    @Transactional
    public AppUser demoUser() {
        AppUser user = user("temoin");
        AppUser.<AppUser>findById(user.id).isDemo = true;
        return user;
    }

    /** Retire tous les accès de l'utilisateur (ses collections restent, sans lui). */
    @Transactional
    public AppUser withoutCollections(AppUser user) {
        AppUser managed = AppUser.findById(user.id);
        managed.currentCollection = null;
        CollectionAccount.delete("user.id", user.id);
        Collection.update("owner = null where owner.id = ?1", user.id);
        return managed;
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

    /** Espèce de test : `taxo` = genre, famille, ordre, classe, règne. */
    @Transactional
    public Species species(String latin, String... taxo) {
        Species s = Species.find("latinName", latin).firstResult();
        if (s != null && taxo.length == 0) return s;
        if (s == null) s = new Species();
        s.latinName = latin;
        s.genus = taxo.length > 0 ? taxo[0] : latin.split(" ")[0];
        s.species = latin.split(" ")[1];
        if (taxo.length > 1) s.family = taxo[1];
        if (taxo.length > 2) s.orderField = taxo[2];
        if (taxo.length > 3) s.classField = taxo[3];
        if (taxo.length > 4) s.kingdom = taxo[4];
        if (!s.isPersistent()) s.persist();
        return s;
    }

    /** Ajoute une photo dans `collection`, uploadée par `uploader` à `uploadedAt`. */
    @Transactional
    public Photo photo(Collection collection, AppUser uploader, Species species,
                       String country, String region, OffsetDateTime uploadedAt) {
        UploadAction ua = new UploadAction();
        ua.uploadId = UUID.randomUUID();
        ua.user = AppUser.findById(uploader.id);
        ua.collection = Collection.findById(collection.id);
        ua.createdAt = uploadedAt;
        ua.imagesUploaded = 1;
        ua.persist();
        Photo p = new Photo();
        p.collection = ua.collection;
        p.specie = Species.findById(species.id);
        p.uploadAction = ua;
        p.country = country;
        p.region = region;
        p.continent = "Europe";
        String path = "/media/main/images/" + collection.id + "/small/" + ua.uploadId + ".jpg";
        p.photo = path;
        p.thumbnail = path.replace("/small/", "/vignettes/");
        p.hash = ua.uploadId.toString();
        p.persist();
        return p;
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

    @Transactional
    public void setDetails(Long photoId, String details) {
        Photo.<Photo>findById(photoId).details = details;
    }

    @Transactional
    public void setPhylum(Long speciesId, String phylum) {
        fr.speciarium.model.Species.<fr.speciarium.model.Species>findById(speciesId).phylum = phylum;
    }
}
