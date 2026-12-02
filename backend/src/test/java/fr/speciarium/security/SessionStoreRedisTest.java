package fr.speciarium.security;

import io.quarkus.redis.client.RedisClient;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.QuarkusTestProfile;
import io.quarkus.test.junit.TestProfile;
import jakarta.enterprise.inject.Instance;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Sessions stockées dans Redis (Dev Services) : elles survivent à un redémarrage. */
@QuarkusTest
@TestProfile(SessionStoreRedisTest.RedisSessions.class)
class SessionStoreRedisTest {

    public static class RedisSessions implements QuarkusTestProfile {
        @Override
        public Map<String, String> getConfigOverrides() {
            return Map.of("speciarium.session.use-redis", "true");
        }
    }

    @Inject SessionStore store;
    @Inject Instance<RedisClient> redis;

    @Test
    void session_retrouvee_par_une_nouvelle_instance_apres_redemarrage() {
        String token = store.create(42L);

        // Nouvelle instance = état mémoire vide, comme après un redémarrage du backend.
        SessionStore restarted = new SessionStore();
        restarted.redisInstance = redis;
        restarted.ttlSeconds = 60;
        restarted.useRedis = true;
        restarted.init();

        assertEquals(42L, restarted.resolve(token).orElseThrow());
        restarted.destroy(token);
        assertTrue(store.resolve(token).isEmpty());
    }
}
