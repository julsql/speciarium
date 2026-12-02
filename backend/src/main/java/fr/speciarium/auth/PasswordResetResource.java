package fr.speciarium.auth;

import fr.speciarium.model.AppUser;
import fr.speciarium.security.DjangoPasswordHasher;
import fr.speciarium.security.PasswordPolicy;
import fr.speciarium.security.PasswordResetTokens;
import io.quarkus.mailer.Mail;
import io.quarkus.mailer.Mailer;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import java.util.Map;

@Path("/api/auth/password-reset")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class PasswordResetResource {

    private static final Logger LOG = Logger.getLogger(PasswordResetResource.class);
    static final String SUBJECT = "Réinitialisation de votre mot de passe Speciarium";
    static final String INVALID_LINK = "Ce lien de réinitialisation n’est plus valide. Veuillez refaire une demande.";

    @Inject Mailer mailer;
    @Inject PasswordResetTokens tokens;
    @Inject DjangoPasswordHasher hasher;

    @ConfigProperty(name = "speciarium.site-url")
    String siteUrl;

    public static class RequestBody { public String email; }
    public static class ConfirmBody { public String password; public String confirmation; }

    /** Toujours 204 : on ne révèle pas si un compte existe pour cette adresse. */
    @POST
    public Response request(RequestBody body) {
        if (body == null || body.email == null || body.email.isBlank()) {
            return Response.status(400).entity(Map.of("error", "Adresse email requise.")).build();
        }
        AppUser user = AppUser.find("lower(email) = lower(?1) and isActive = true and isDemo = false",
            body.email.trim()).firstResult();
        if (user != null) {
            String link = siteUrl.replaceAll("/+$", "") + "/reset-password/"
                + PasswordResetTokens.encodeUid(user.id) + "/" + tokens.make(user);
            mailer.send(Mail.withText(user.email, SUBJECT, body(user.username, link)));
            LOG.infof("Lien de réinitialisation envoyé à l'utilisateur %d", user.id);
        }
        return Response.noContent().build();
    }

    @GET
    @Path("/{uid}/{token}")
    public Response check(@PathParam("uid") String uid, @PathParam("token") String token) {
        return resolve(uid, token) != null
            ? Response.noContent().build()
            : Response.status(400).entity(Map.of("error", INVALID_LINK)).build();
    }

    @POST
    @Path("/{uid}/{token}")
    @Transactional
    public Response confirm(@PathParam("uid") String uid, @PathParam("token") String token, ConfirmBody body) {
        AppUser user = resolve(uid, token);
        if (user == null) return Response.status(400).entity(Map.of("error", INVALID_LINK)).build();
        if (body == null || body.password == null || !body.password.equals(body.confirmation)) {
            return Response.status(400).entity(Map.of("error", "Les deux mots de passe ne correspondent pas.")).build();
        }
        String problem = PasswordPolicy.validate(body.password, user.username);
        if (problem != null) return Response.status(400).entity(Map.of("error", problem)).build();
        user.password = hasher.hash(body.password);
        return Response.noContent().build();
    }

    private AppUser resolve(String uid, String token) {
        Long id = PasswordResetTokens.decodeUid(uid);
        if (id == null) return null;
        AppUser user = AppUser.findById(id);
        if (user == null || !user.isActive || user.isDemo) return null;
        return tokens.check(user, token) ? user : null;
    }

    static String body(String username, String link) {
        return "Bonjour " + username + ",\n\n"
            + "Vous avez demandé la réinitialisation de votre mot de passe. Cliquez sur le lien ci-dessous :\n\n"
            + link + "\n\n"
            + "Si vous n'avez rien demandé, ignorez ce message.\n\n"
            + "Merci,\nL'équipe de Speciarium\n";
    }
}
