package fr.speciarium.retrospective;

import fr.speciarium.model.AppUser;
import fr.speciarium.security.CurrentUser;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.time.LocalDate;
import java.util.Map;

@Path("/api/retrospective")
@Produces(MediaType.APPLICATION_JSON)
public class RetrospectiveResource {

    @Inject CurrentUser current;
    @Inject RetrospectiveService service;

    public record SeasonDto(boolean inSeason, int year) {}

    /** Public : indique si la rétrospective doit être mise en avant (lien + bandeau). */
    @GET
    @Path("/season")
    public SeasonDto season() {
        LocalDate today = RetrospectivePeriod.today();
        return new SeasonDto(RetrospectivePeriod.isSeason(today), RetrospectivePeriod.year(today));
    }

    @GET
    public Response mine() {
        AppUser user = current.require();
        return privateResponse(compute(user));
    }

    /** Page publique partagée par lien ; un jeton inconnu (ou ancien format) renvoie 404. */
    @GET
    @Path("/shared/{token}")
    public Response shared(@PathParam("token") String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]+")) throw new NotFoundException();
        AppUser user = AppUser.findByShareToken(token);
        if (user == null) throw new NotFoundException();
        return privateResponse(compute(user).withoutToken());
    }

    @POST
    @Path("/regenerate")
    @Transactional
    public Response regenerate() {
        AppUser user = current.require();
        if (user.isDemo) {
            return Response.status(403)
                .entity(Map.of("error", "Action non autorisée pour l'utilisateur témoin.")).build();
        }
        AppUser managed = AppUser.findById(user.id);
        return Response.ok(Map.of("shareToken", managed.regenerateShareToken())).build();
    }

    private RetrospectiveDto compute(AppUser user) {
        LocalDate today = RetrospectivePeriod.today();
        return service.compute(user, RetrospectivePeriod.year(today), today);
    }

    private static Response privateResponse(Object entity) {
        return Response.ok(entity)
            .header("X-Robots-Tag", "noindex, nofollow")
            .header("Referrer-Policy", "no-referrer")
            .build();
    }
}
