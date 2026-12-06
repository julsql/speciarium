package fr.speciarium.resource;

import fr.speciarium.account.AccountDeletionService;
import fr.speciarium.service.CollectionService;

import fr.speciarium.security.PasswordPolicy;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Photo;
import fr.speciarium.model.UploadAction;
import fr.speciarium.security.CurrentUser;
import fr.speciarium.security.DjangoPasswordHasher;
import fr.speciarium.security.SessionStore;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Path("/api/profile")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class ProfileResource {

    @Inject CurrentUser current;
    @Inject DjangoPasswordHasher hasher;
    @Inject SessionStore sessions;
    @Inject AccountDeletionService accounts;

    public static class UsernameRequest { public String username; }
    public static class EmailRequest { public String email; }
    public static class PasswordRequest {
        public String oldPassword;
        public String newPassword;
    }
    public static class DeleteRequest { public String password; }

    public record UploadHistoryDto(
        UUID uploadId,
        OffsetDateTime createdAt,
        int imagesUploaded,
        int imagesDeleted,
        int imagesChanged,
        Long collectionId,
        String collectionTitle
    ) {}

    /** Totaux du profil : toutes les collections de l'utilisateur, pas seulement l'active. */
    public record ProfileStatsDto(long species, long photos, long countries, int memberSince) {}

    @GET
    @Path("/stats")
    public ProfileStatsDto stats() {
        AppUser user = current.require();
        var em = Photo.getEntityManager();
        long photos = em.createQuery(
            "select count(p) from Photo p where p.collection.owner.id = :u", Long.class)
            .setParameter("u", user.id).getSingleResult();
        long species = em.createQuery(
            "select count(distinct p.specie.id) from Photo p where p.collection.owner.id = :u", Long.class)
            .setParameter("u", user.id).getSingleResult();
        long countries = em.createQuery(
            "select count(distinct p.country) from Photo p where p.collection.owner.id = :u and p.country <> ''",
            Long.class).setParameter("u", user.id).getSingleResult();
        return new ProfileStatsDto(species, photos, countries, user.dateJoined.getYear());
    }

    /** Profondeur de l'historique « Activité récente ». */
    static final int HISTORY_MONTHS = 3;

    @GET
    @Path("/uploads")
    public List<UploadHistoryDto> myUploads() {
        AppUser user = current.require();
        // Historique limité aux 3 derniers mois ; les imports annulés n'y figurent pas.
        OffsetDateTime since = OffsetDateTime.now().minusMonths(HISTORY_MONTHS);
        return UploadAction.<UploadAction>list(
            "user.id = ?1 and createdAt >= ?2 and status not in ('cancelling', 'cancelled')"
                + " order by createdAt desc", user.id, since)
            .stream().map(ua -> new UploadHistoryDto(
                ua.uploadId, ua.createdAt,
                ua.imagesUploaded, ua.imagesDeleted, ua.imagesChanged,
                ua.collection.id, ua.collection.title
            )).toList();
    }

    /**
     * Colonnes visibles du tableau des espèces (écarts aux défauts, clés connues seulement).
     * L'utilisateur témoin est partagé : ses choix ne sont pas enregistrés.
     */
    @PUT
    @Path("/species-columns")
    @Transactional
    public Map<String, Boolean> updateSpeciesColumns(Map<String, Boolean> columns) {
        AppUser user = current.requireManaged();
        if (user.isDemo) return columns == null ? Map.of() : columns;
        Map<String, Boolean> clean = new java.util.TreeMap<>();
        if (columns != null) {
            columns.forEach((k, v) -> {
                if (v != null && SPECIES_COLUMNS.contains(k)) clean.put(k, v);
            });
        }
        user.speciesColumns = new java.util.HashMap<>(clean);
        return clean;
    }

    static final java.util.Set<String> SPECIES_COLUMNS = java.util.Set.of(
        "photo", "latin", "french", "kingdom", "phylum", "class", "order", "family", "genus",
        "continent", "country", "region", "year", "date", "comments", "n");

    @PATCH
    @Path("/username")
    @Transactional
    public Response updateUsername(UsernameRequest req) {
        AppUser user = current.requireManaged();
        CollectionService.denyDemo(user);
        if (req.username == null || req.username.isBlank()) {
            return Response.status(400).entity(Map.of("error", "username_required")).build();
        }
        AppUser existing = AppUser.findByUsername(req.username);
        if (existing != null && !existing.id.equals(user.id)) {
            return Response.status(409).entity(Map.of("error", "username_taken")).build();
        }
        user.username = req.username;
        return Response.ok(Map.of("username", user.username)).build();
    }

    @PATCH
    @Path("/email")
    @Transactional
    public Response updateEmail(EmailRequest req) {
        AppUser user = current.requireManaged();
        CollectionService.denyDemo(user);
        if (req.email == null || req.email.isBlank()) {
            return Response.status(400).entity(Map.of("error", "email_required")).build();
        }
        AppUser existing = AppUser.findByEmail(req.email);
        if (existing != null && !existing.id.equals(user.id)) {
            return Response.status(409).entity(Map.of("error", "email_taken")).build();
        }
        user.email = req.email;
        return Response.ok(Map.of("email", user.email)).build();
    }

    @PATCH
    @Path("/password")
    @Transactional
    public Response updatePassword(PasswordRequest req) {
        AppUser user = current.requireManaged();
        CollectionService.denyDemo(user);
        if (!hasher.verify(req.oldPassword, user.password)) {
            return Response.status(400).entity(Map.of("error", "wrong_password")).build();
        }
        String problem = PasswordPolicy.validate(req.newPassword, user.username);
        if (problem != null) {
            return Response.status(400).entity(Map.of("error", "weak_password", "message", problem)).build();
        }
        user.password = hasher.hash(req.newPassword);
        return Response.noContent().build();
    }

    @POST
    @Path("/delete")
    public Response deleteAccount(DeleteRequest req) {
        AppUser user = current.require();
        CollectionService.denyDemo(user);
        if (req == null || !hasher.verify(req.password, user.password)) {
            return Response.status(400).entity(Map.of("error", "wrong_password",
                "message", "Mot de passe incorrect. Le compte n'a pas été supprimé.")).build();
        }
        if (current.getToken() != null) sessions.destroy(current.getToken());
        accounts.deleteWithMedia(user.id);
        return Response.noContent().build();
    }
}
