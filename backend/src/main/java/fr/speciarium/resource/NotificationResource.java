package fr.speciarium.resource;

import fr.speciarium.model.CollectionAccount;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.UploadAction;
import fr.speciarium.model.UploadSeen;
import fr.speciarium.security.CurrentUser;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Path("/api/notifications")
@Produces(MediaType.APPLICATION_JSON)
public class NotificationResource {

    @Inject CurrentUser current;
    @PersistenceContext EntityManager em;

    public record NotificationDto(
        UUID uploadId,
        OffsetDateTime createdAt,
        int imagesUploaded,
        Long collectionId,
        String collectionTitle,
        String username,
        boolean seen
    ) {}

    private static final int HISTORY_MONTHS = 3;

    /** Uploads des autres membres sur les 3 derniers mois, non vus en tête. */
    @GET
    public List<NotificationDto> list() {
        AppUser user = current.require();
        @SuppressWarnings("unchecked")
        List<Object[]> rows = em.createQuery(
            "select ua.uploadId, ua.createdAt, ua.imagesUploaded, " +
            "       ua.collection.id, ua.collection.title, ua.user.username, " +
            "       (select count(s) > 0 from UploadSeen s where s.upload = ua and s.user.id = :uid) " +
            "from UploadAction ua " +
            "where ua.imagesUploaded > 0 " +
            "  and ua.user.id <> :uid " +
            "  and ua.createdAt >= :since " +
            "  and exists (select 1 from CollectionAccount ca " +
            "              where ca.collection = ua.collection and ca.user.id = :uid) " +
            "order by ua.createdAt desc"
        ).setParameter("uid", user.id)
         .setParameter("since", OffsetDateTime.now().minusMonths(HISTORY_MONTHS))
         .getResultList();

        return rows.stream().map(r -> new NotificationDto(
            (UUID) r[0], (OffsetDateTime) r[1], ((Number) r[2]).intValue(),
            ((Number) r[3]).longValue(), (String) r[4], (String) r[5], (Boolean) r[6]
        // Tri stable : l'ordre antéchronologique est conservé dans chaque groupe.
        )).sorted(Comparator.comparing(NotificationDto::seen)).toList();
    }

    @POST
    @Path("/{id}/seen")
    @Consumes(MediaType.WILDCARD)
    @Transactional
    public Response markSeen(@PathParam("id") UUID id) {
        AppUser user = current.require();
        UploadAction action = UploadAction.findById(id);
        // Introuvable ou hors des collections de l'utilisateur : même réponse.
        if (action == null || CollectionAccount.count("collection.id = ?1 and user.id = ?2",
                action.collection.id, user.id) == 0) {
            throw new NotFoundException();
        }
        long existing = UploadSeen.count("upload.uploadId = ?1 and user.id = ?2", id, user.id);
        if (existing == 0) {
            UploadSeen s = new UploadSeen();
            s.upload = action;
            s.user = user;
            s.persist();
        }
        return Response.noContent().build();
    }
}
