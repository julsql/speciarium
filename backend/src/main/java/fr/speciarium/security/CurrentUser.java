package fr.speciarium.security;

import fr.speciarium.model.AppUser;
import io.quarkus.runtime.annotations.RegisterForReflection;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.NotAuthorizedException;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerRequestFilter;
import jakarta.ws.rs.core.Cookie;
import jakarta.ws.rs.ext.Provider;
import org.eclipse.microprofile.config.inject.ConfigProperty;

@Provider
@RequestScoped
@RegisterForReflection
public class CurrentUser implements ContainerRequestFilter {

    @Inject
    SessionStore sessions;

    @ConfigProperty(name = "speciarium.session.cookie-name")
    String cookieName;

    private AppUser user;
    private String token;
    private boolean resolved;

    /**
     * Ne lit que le cookie : la session (Redis + base) n'est résolue qu'au premier besoin.
     * Les images (/media), publiques, ne la consultent donc jamais : une page de centaines de
     * vignettes saturait le pool Redis (ConnectionPoolTooBusyException → 500, vignettes vides).
     */
    @Override
    public void filter(ContainerRequestContext ctx) {
        Cookie cookie = ctx.getCookies().get(cookieName);
        token = cookie == null ? null : cookie.getValue();
    }

    private AppUser user() {
        if (!resolved) {
            resolved = true;
            if (token != null) {
                user = sessions.resolve(token).map(id -> AppUser.<AppUser>findById(id)).orElse(null);
            }
        }
        return user;
    }

    public boolean isAuthenticated() {
        AppUser u = user();
        return u != null && u.isActive;
    }

    public AppUser require() {
        if (!isAuthenticated()) throw new NotAuthorizedException("session");
        return user;
    }

    /**
     * Utilisateur rattaché à la transaction en cours : à utiliser pour toute
     * modification (l'instance chargée par le filtre est détachée).
     */
    public AppUser requireManaged() {
        return AppUser.findById(require().id);
    }

    public AppUser get() {
        return user();
    }

    public String getToken() {
        return token;
    }

    public boolean isDemo() {
        AppUser u = user();
        return u != null && u.isDemo;
    }
}
