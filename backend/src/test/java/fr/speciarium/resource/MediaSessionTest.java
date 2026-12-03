package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import fr.speciarium.security.SessionStore;
import fr.speciarium.support.TestData;
import io.quarkus.arc.ClientProxy;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.greaterThan;
import static org.junit.jupiter.api.Assertions.assertEquals;

@QuarkusTest
class MediaSessionTest {

    @Inject TestData data;
    @Inject SessionStore real;

    @ConfigProperty(name = "speciarium.media.root") String mediaRoot;

    /** Compte les résolutions de session, puis délègue au vrai store. */
    static class CountingStore extends SessionStore {
        final AtomicInteger resolves = new AtomicInteger();
        final SessionStore delegate;
        CountingStore(SessionStore delegate) { this.delegate = delegate; }
        @Override public Optional<Long> resolve(String token) {
            resolves.incrementAndGet();
            return delegate.resolve(token);
        }
    }

    @Test
    void les_images_ne_consultent_pas_la_session() throws Exception {
        AppUser user = data.user("media");
        String cookie = TestData.login(user);
        Path file = Path.of(mediaRoot, "main/images/test/vignettes/a.jpg");
        Files.createDirectories(file.getParent());
        Files.write(file, new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF});

        // Délègue à l'instance réelle (pas au proxy, qui renverrait vers le mock).
        CountingStore counting = new CountingStore(ClientProxy.unwrap(real));
        QuarkusMock.installMockForType(counting, SessionStore.class);

        // Une image avec cookie : servie sans lire la session (Redis en prod).
        given().cookie("speciarium_session", cookie).get("/media/main/images/test/vignettes/a.jpg")
            .then().statusCode(200);
        assertEquals(0, counting.resolves.get());

        // Une route authentifiée la lit toujours, une seule fois par requête.
        given().cookie("speciarium_session", cookie).get("/api/auth/me")
            .then().statusCode(200).body("id", greaterThan(0));
        assertEquals(1, counting.resolves.get());
    }
}
