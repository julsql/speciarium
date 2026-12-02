package fr.speciarium.account;

import fr.speciarium.collection.CollectionCleaner;
import fr.speciarium.model.*;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;

import java.util.List;

/**
 * Suppression d'un compte et de toutes ses données (port de `delete_account`).
 * Les clés étrangères Django ne sont pas en ON DELETE CASCADE côté base :
 * la cascade est donc faite explicitement, dans l'ordre des dépendances.
 */
@ApplicationScoped
public class AccountDeletionService {

    @Inject EntityManager em;
    @Inject CollectionCleaner cleaner;

    /** @return les ids des collections supprimées (pour nettoyer leurs médias). */
    @Transactional
    public List<Long> delete(Long userId) {
        List<Long> owned = em.createQuery("select c.id from Collection c where c.owner.id = :u", Long.class)
            .setParameter("u", userId).getResultList();

        // Personne ne doit garder une collection supprimée comme collection courante.
        em.createQuery("update AppUser u set u.currentCollection = null " +
                "where u.id = :u or u.currentCollection.id in :owned")
            .setParameter("u", userId).setParameter("owned", owned.isEmpty() ? List.of(-1L) : owned)
            .executeUpdate();

        if (!owned.isEmpty()) {
            List<Long> species = em.createQuery(
                    "select distinct p.specie.id from Photo p where p.collection.id in :owned", Long.class)
                .setParameter("owned", owned).getResultList();
            exec("delete from Photo p where p.collection.id in :ids", owned);
            exec("delete from UploadSeen s where s.upload.uploadId in " +
                "(select ua.uploadId from UploadAction ua where ua.collection.id in :ids)", owned);
            exec("delete from UploadAction ua where ua.collection.id in :ids", owned);
            exec("delete from CollectionAccount ca where ca.collection.id in :ids", owned);
            exec("delete from Collection c where c.id in :ids", owned);
            if (!species.isEmpty()) {
                em.createQuery("delete from Species s where s.id in :ids " +
                        "and not exists (select 1 from Photo p where p.specie.id = s.id)")
                    .setParameter("ids", species).executeUpdate();
            }
        }

        // Traces de l'utilisateur dans les collections des autres.
        List<Long> self = List.of(userId);
        em.createQuery("update Photo p set p.uploadAction = null where p.uploadAction.uploadId in " +
                "(select ua.uploadId from UploadAction ua where ua.user.id = :u)")
            .setParameter("u", userId).executeUpdate();
        exec("delete from UploadSeen s where s.upload.uploadId in " +
            "(select ua.uploadId from UploadAction ua where ua.user.id in :ids)", self);
        exec("delete from UploadSeen s where s.user.id in :ids", self);
        exec("delete from UploadAction ua where ua.user.id in :ids", self);
        exec("delete from CollectionAccount ca where ca.user.id in :ids", self);
        exec("delete from AppUser u where u.id in :ids", self);
        return owned;
    }

    /** Supprime le compte puis les dossiers médias de ses collections. */
    public void deleteWithMedia(Long userId) {
        delete(userId).forEach(cleaner::deleteMedia);
    }

    private void exec(String jpql, List<Long> ids) {
        em.createQuery(jpql).setParameter("ids", ids).executeUpdate();
    }
}
