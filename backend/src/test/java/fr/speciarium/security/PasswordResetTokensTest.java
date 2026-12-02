package fr.speciarium.security;

import fr.speciarium.model.AppUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;

class PasswordResetTokensTest {

    private static final Instant NOW = Instant.parse("2026-12-02T10:00:00Z");
    private PasswordResetTokens tokens;
    private AppUser user;

    @BeforeEach
    void setUp() {
        tokens = new PasswordResetTokens();
        tokens.secret = "secret";
        tokens.ttlSeconds = Duration.ofDays(3).toSeconds();
        tokens.setClock(Clock.fixed(NOW, ZoneOffset.UTC));
        user = new AppUser();
        user.id = 42L;
        user.password = "pbkdf2_sha256$1$sel$hash";
        user.email = "a@test.local";
    }

    @Test
    void uid_aller_retour() {
        assertEquals(42L, PasswordResetTokens.decodeUid(PasswordResetTokens.encodeUid(42)));
        assertNull(PasswordResetTokens.decodeUid("%%%"));
        assertNull(PasswordResetTokens.decodeUid("YWJj")); // "abc"
    }

    @Test
    void jeton_valide() {
        assertTrue(tokens.check(user, tokens.make(user)));
    }

    @Test
    void jeton_invalide_apres_changement_de_mot_de_passe() {
        String token = tokens.make(user);
        user.password = "pbkdf2_sha256$1$sel$autre";
        assertFalse(tokens.check(user, token));
    }

    @Test
    void jeton_expire_apres_trois_jours() {
        String token = tokens.make(user);
        tokens.setClock(Clock.fixed(NOW.plus(Duration.ofDays(3)).plusSeconds(1), ZoneOffset.UTC));
        assertFalse(tokens.check(user, token));
    }

    @Test
    void jeton_d_un_autre_utilisateur_ou_falsifie() {
        String token = tokens.make(user);
        AppUser other = new AppUser();
        other.id = 43L;
        other.password = user.password;
        other.email = user.email;
        assertFalse(tokens.check(other, token));
        assertFalse(tokens.check(user, token + "x"));
        assertFalse(tokens.check(user, "pasdetiret"));
        assertFalse(tokens.check(user, "zzzz-abc"));
    }

    @Test
    void autre_secret_refuse() {
        String token = tokens.make(user);
        tokens.secret = "autre";
        assertFalse(tokens.check(user, token));
    }
}
