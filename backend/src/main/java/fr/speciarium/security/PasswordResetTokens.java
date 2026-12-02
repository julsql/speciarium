package fr.speciarium.security;

import fr.speciarium.model.AppUser;
import jakarta.enterprise.context.ApplicationScoped;
import org.eclipse.microprofile.config.inject.ConfigProperty;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.Base64;
import java.util.Objects;

/**
 * Jetons de réinitialisation sans état, sur le modèle de Django :
 * `<horodatage base36>-<HMAC>` où le HMAC couvre l'id, le hash du mot de passe
 * et la dernière connexion. Changer de mot de passe invalide donc le lien.
 */
@ApplicationScoped
public class PasswordResetTokens {

    @ConfigProperty(name = "speciarium.secret")
    String secret;

    @ConfigProperty(name = "speciarium.password-reset.ttl-seconds", defaultValue = "259200")
    long ttlSeconds;

    Clock clock = Clock.systemUTC();

    public static String encodeUid(long id) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(Long.toString(id).getBytes(StandardCharsets.UTF_8));
    }

    /** @return l'identifiant, ou null si l'uid est mal formé. */
    public static Long decodeUid(String uid) {
        try {
            return Long.valueOf(new String(Base64.getUrlDecoder().decode(uid), StandardCharsets.UTF_8));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    public String make(AppUser user) {
        long ts = clock.instant().getEpochSecond();
        return Long.toString(ts, 36) + "-" + sign(user, ts);
    }

    public boolean check(AppUser user, String token) {
        if (user == null || token == null) return false;
        int dash = token.indexOf('-');
        if (dash <= 0) return false;
        long ts;
        try {
            ts = Long.parseLong(token.substring(0, dash), 36);
        } catch (NumberFormatException e) {
            return false;
        }
        long age = clock.instant().getEpochSecond() - ts;
        if (age < 0 || age > ttlSeconds) return false;
        return MessageDigest.isEqual(
            sign(user, ts).getBytes(StandardCharsets.UTF_8),
            token.substring(dash + 1).getBytes(StandardCharsets.UTF_8));
    }

    private String sign(AppUser user, long ts) {
        String lastLogin = user.lastLogin == null ? "" : Long.toString(user.lastLogin.toEpochSecond());
        String payload = user.id + "|" + user.password + "|" + lastLogin + "|" + user.email + "|" + ts;
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(("password-reset|" + secret).getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] sig = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(sig).substring(0, 32);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    void setClock(Clock clock) {
        this.clock = Objects.requireNonNull(clock);
    }
}
