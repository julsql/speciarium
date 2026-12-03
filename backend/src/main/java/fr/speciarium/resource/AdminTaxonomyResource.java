package fr.speciarium.resource;

import fr.speciarium.common.ApiError;
import fr.speciarium.model.AppUser;
import fr.speciarium.security.CurrentUser;
import fr.speciarium.taxonomy.PhylumBackfill;
import jakarta.inject.Inject;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

/**
 * Rattrapage des embranchements des espèces existantes (superutilisateur uniquement).
 * POST lance le traitement (simulation par défaut), GET donne l'avancement et le rapport.
 */
@Path("/api/admin/taxonomy/phylum")
@Produces(MediaType.APPLICATION_JSON)
public class AdminTaxonomyResource {

    @Inject CurrentUser current;
    @Inject PhylumBackfill backfill;

    @POST
    public Response start(
        @QueryParam("dry_run") @DefaultValue("true") boolean dryRun,
        @QueryParam("limit") Integer limit,
        @QueryParam("delay_ms") @DefaultValue("2000") long delayMs
    ) {
        requireSuperuser();
        if (!backfill.start(dryRun, limit, Math.max(delayMs, 0))) {
            throw new ApiError(409, "already_running", "Un rattrapage est déjà en cours.");
        }
        return Response.accepted(backfill.status()).build();
    }

    @GET
    public PhylumBackfill.Status status() {
        requireSuperuser();
        return backfill.status();
    }

    private void requireSuperuser() {
        AppUser user = current.require();
        if (!user.isSuperuser) throw new ApiError(403, "forbidden", "Réservé aux administrateurs.");
    }
}
