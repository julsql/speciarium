package fr.speciarium.resource;

import fr.speciarium.collection.CollectionCleaner;
import fr.speciarium.common.ApiError;
import fr.speciarium.dto.CollectionDto;
import fr.speciarium.model.*;
import fr.speciarium.security.CurrentUser;
import fr.speciarium.service.CollectionService;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.util.Comparator;
import java.util.List;

import static fr.speciarium.service.CollectionService.denyDemo;
import static fr.speciarium.service.CollectionService.isOwner;

@Path("/api/collections")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class CollectionResource {

    static final int TITLE_MAX = 100;

    @Inject CurrentUser current;
    @Inject CollectionService collections;
    @Inject CollectionCleaner cleaner;

    public static class TitleRequest { public String title; }
    public static class AddUserRequest {
        public Long collectionId;
        public String username;
    }

    /** Collections accessibles : celles possédées d'abord, puis par date de création. */
    @GET
    public List<CollectionDto> list() {
        AppUser user = current.require();
        List<Collection> accessible = Collection.list(
            "id in (select ca.collection.id from CollectionAccount ca where ca.user.id = ?1) or owner.id = ?1",
            user.id);
        return accessible.stream()
            .sorted(Comparator.comparing((Collection c) -> !isOwner(user, c)).thenComparing(c -> c.createdAt))
            .map(c -> toDto(user, c))
            .toList();
    }

    @POST
    @Transactional
    public Response create(TitleRequest req) {
        AppUser user = current.require();
        denyDemo(user);
        String title = validTitle(req);
        if (Collection.count("owner.id = ?1 and title = ?2", user.id, title) > 0) {
            throw new ApiError(409, "title_taken", "Vous avez déjà une collection avec ce titre.");
        }
        Collection c = new Collection();
        c.title = title;
        c.owner = AppUser.findById(user.id);
        c.persist();
        CollectionAccount link = new CollectionAccount();
        link.collection = c;
        link.user = c.owner;
        link.persist();
        return Response.status(201).entity(CollectionDto.from(c, 0, 0)).build();
    }

    @POST
    @Path("/{id}/select")
    @Consumes(MediaType.WILDCARD)
    @Transactional
    public Response select(@PathParam("id") Long id) {
        AppUser user = current.require();
        Collection c = collections.requireAccessible(user, id);
        AppUser.<AppUser>findById(user.id).currentCollection = c;
        return Response.noContent().build();
    }

    @PATCH
    @Path("/{id}")
    @Transactional
    public CollectionDto rename(@PathParam("id") Long id, TitleRequest req) {
        AppUser user = current.require();
        denyDemo(user);
        Collection c = collections.requireOwned(user, id);
        String title = validTitle(req);
        if (Collection.count("owner.id = ?1 and title = ?2 and id <> ?3", c.owner.id, title, c.id) > 0) {
            throw new ApiError(409, "title_taken", "Vous avez déjà une collection avec ce titre.");
        }
        c.title = title;
        return toDto(user, c);
    }

    /**
     * Supprime une collection vide qui n'est pas la seule de son propriétaire ;
     * les utilisateurs qui l'avaient comme collection courante sont redirigés.
     */
    @DELETE
    @Path("/{id}")
    @Transactional
    public Response delete(@PathParam("id") Long id) {
        AppUser user = current.require();
        denyDemo(user);
        Collection c = collections.requireOwned(user, id);
        if (Photo.count("collection.id", c.id) > 0) {
            throw new ApiError(400, "collection_not_empty",
                "Impossible de supprimer : la collection contient des photos.");
        }
        Collection fallback = Collection.<Collection>find(
            "owner.id = ?1 and id <> ?2 order by createdAt", c.owner.id, c.id).firstResult();
        if (fallback == null) {
            throw new ApiError(400, "last_collection", "Impossible de supprimer : c'est votre seule collection.");
        }
        for (AppUser u : AppUser.<AppUser>list("currentCollection.id", c.id)) {
            u.currentCollection = u.id.equals(c.owner.id) ? fallback : null;
        }
        UploadSeen.delete("upload.collection.id", c.id);
        UploadAction.delete("collection.id", c.id);
        CollectionAccount.delete("collection.id", c.id);
        c.delete();
        cleaner.deleteMedia(id);
        return Response.noContent().build();
    }

    @POST
    @Path("/share")
    @Transactional
    public Response addUser(AddUserRequest req) {
        AppUser user = current.require();
        denyDemo(user);
        Collection c = collections.requireOwned(user, req.collectionId);
        AppUser target = req.username == null ? null : AppUser.findByUsername(req.username.trim());
        if (target == null) throw new ApiError(404, "user_not_found", "Utilisateur inexistant");
        if (CollectionAccount.count("collection.id = ?1 and user.id = ?2", c.id, target.id) > 0) {
            throw new ApiError(409, "already_member", "Utilisateur déjà ajouté");
        }
        CollectionAccount link = new CollectionAccount();
        link.collection = c;
        link.user = target;
        link.persist();
        return Response.noContent().build();
    }

    @DELETE
    @Path("/{id}/members/{username}")
    @Transactional
    public Response removeUser(@PathParam("id") Long id, @PathParam("username") String username) {
        AppUser user = current.require();
        denyDemo(user);
        Collection c = collections.requireOwned(user, id);
        AppUser target = AppUser.findByUsername(username);
        if (target == null) throw new ApiError(404, "user_not_found", "Utilisateur inexistant");
        if (isOwner(target, c)) {
            throw new ApiError(400, "owner_not_removable", "Le propriétaire ne peut pas être retiré.");
        }
        CollectionAccount.delete("collection.id = ?1 and user.id = ?2", c.id, target.id);
        if (target.currentCollection != null && target.currentCollection.id.equals(c.id)) {
            target.currentCollection = null;
        }
        return Response.noContent().build();
    }

    /** Réconcilie fichiers et base (appelé après chaque upload). */
    @POST
    @Path("/{id}/clean")
    @Consumes(MediaType.WILDCARD)
    public CollectionCleaner.Result clean(@PathParam("id") Long id) {
        AppUser user = current.require();
        denyDemo(user);
        collections.requireOwned(user, id);
        return cleaner.clean(id);
    }

    private static String validTitle(TitleRequest req) {
        String title = req == null || req.title == null ? "" : req.title.trim();
        if (title.isEmpty()) throw new ApiError(400, "title_required", "Le titre est requis.");
        if (title.length() > TITLE_MAX) {
            throw new ApiError(400, "title_too_long", "Le titre ne doit pas dépasser " + TITLE_MAX + " caractères.");
        }
        return title;
    }

    private static CollectionDto toDto(AppUser user, Collection c) {
        long photos = Photo.count("collection.id", c.id);
        long species = Photo.getEntityManager().createQuery(
                "select count(distinct p.specie.id) from Photo p where p.collection.id = :c", Long.class)
            .setParameter("c", c.id).getSingleResult();
        List<String> members = !isOwner(user, c) ? List.of() : Photo.getEntityManager().createQuery(
                "select ca.user.username from CollectionAccount ca " +
                "where ca.collection.id = :c and ca.user.id <> :owner order by ca.user.username", String.class)
            .setParameter("c", c.id).setParameter("owner", c.owner.id).getResultList();
        return CollectionDto.from(c, photos, species, members);
    }
}
