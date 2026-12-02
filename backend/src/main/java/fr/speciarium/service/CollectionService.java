package fr.speciarium.service;

import fr.speciarium.common.ApiError;
import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.CollectionAccount;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.NotFoundException;

@ApplicationScoped
public class CollectionService {

    /**
     * Collection fictive (jamais persistée) pour un utilisateur sans aucune
     * collection : les requêtes filtrées dessus renvoient des listes vides.
     */
    public static final Collection NONE = new Collection();

    static {
        NONE.id = -1L;
        NONE.title = "";
    }

    public Collection requireAccessible(AppUser user, Long collectionId) {
        Collection c = collectionId == null ? null : Collection.findById(collectionId);
        if (c == null) throw new NotFoundException("collection");
        if (!isOwner(user, c) && !isMember(user, c)) {
            throw new ForbiddenException("collection_not_accessible");
        }
        return c;
    }

    /** Collection dont `user` est propriétaire (les superutilisateurs passent). */
    public Collection requireOwned(AppUser user, Long collectionId) {
        Collection c = requireAccessible(user, collectionId);
        if (!isOwner(user, c) && !user.isSuperuser) throw ApiError.notOwner();
        return c;
    }

    public static void denyDemo(AppUser user) {
        if (user.isDemo) throw ApiError.demo();
    }

    public static boolean isOwner(AppUser user, Collection c) {
        return c.owner != null && c.owner.id.equals(user.id);
    }

    public static boolean isMember(AppUser user, Collection c) {
        return CollectionAccount.count("collection.id = ?1 and user.id = ?2", c.id, user.id) > 0;
    }

    public Collection requireActive(AppUser user) {
        Collection c = user.currentCollection;
        if (c != null) return c;
        // fallback : première collection liée
        CollectionAccount link = CollectionAccount.find("user.id", user.id).firstResult();
        return link != null ? link.collection : NONE;
    }
}
