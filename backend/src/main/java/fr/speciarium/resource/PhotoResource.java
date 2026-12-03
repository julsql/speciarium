package fr.speciarium.resource;

import fr.speciarium.dto.PhotoDto;
import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.Photo;
import fr.speciarium.security.CurrentUser;
import fr.speciarium.service.CollectionService;
import io.quarkus.hibernate.orm.panache.PanacheQuery;
import io.quarkus.panache.common.Parameters;
import fr.speciarium.common.ApiError;
import fr.speciarium.common.EmptyFilter;
import fr.speciarium.common.SearchText;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.util.List;
import java.util.Map;

@Path("/api/photos")
@Produces(MediaType.APPLICATION_JSON)
public class PhotoResource {

    @Inject CurrentUser current;
    @Inject CollectionService collections;

    @GET
    public Map<String, Object> list(
        @QueryParam("search") String search,
        @QueryParam("latin_name") String latinName,
        @QueryParam("french_name") String frenchName,
        @QueryParam("details") String details,
        @QueryParam("kingdom") String kingdom,
        @QueryParam("phylum") String phylum,
        @QueryParam("class_field") String classField,
        @QueryParam("order_field") String orderField,
        @QueryParam("family") String family,
        @QueryParam("continent") String continent,
        @QueryParam("country") String country,
        @QueryParam("region") String region,
        @QueryParam("year") String year,
        @QueryParam("start_date") String startDate,
        @QueryParam("end_date") String endDate,
        @QueryParam("species_id") Long speciesId,
        @QueryParam("upload_action_id") java.util.UUID uploadActionId,
        @QueryParam("page") @DefaultValue("1") int page,
        @QueryParam("per_page") @DefaultValue("60") int perPage,
        @QueryParam("all") boolean all
    ) {
        AppUser user = current.require();
        Collection col = collections.requireActive(user);

        StringBuilder q = new StringBuilder("from Photo p where p.collection.id = :col");
        Parameters params = Parameters.with("col", col.id);

        // Recherche libre et champs texte : mêmes règles que la liste des espèces.
        if (notBlank(search)) {
            String[] terms = SearchText.terms(search);
            for (int t = 0; t < terms.length; t++) {
                String name = "q" + t;
                List<String> or = new java.util.ArrayList<>();
                for (String c : SearchText.JPQL_FIELDS) or.add(SearchText.jpqlCol(c) + " like :" + name);
                or.add("cast(p.year as string) like :" + name);
                q.append(" and (").append(String.join(" or ", or)).append(")");
                params.and(name, SearchText.pattern(terms[t]));
            }
        }
        if (notBlank(latinName)) {
            q.append(" and ").append(SearchText.jpqlCol("p.specie.latinName")).append(" like :latin");
            params.and("latin", SearchText.pattern(latinName));
        }
        if (notBlank(frenchName)) {
            q.append(" and ").append(SearchText.jpqlCol("p.specie.frenchName")).append(" like :french");
            params.and("french", SearchText.pattern(frenchName));
        }
        if (notBlank(details)) {
            q.append(" and ").append(SearchText.jpqlCol("p.details")).append(" like :details");
            params.and("details", SearchText.pattern(details));
        }
        eqOrBlank(q, params, "p.specie.kingdom", "kingdom", kingdom);
        eqOrBlank(q, params, "p.specie.phylum", "phylum", phylum);
        eqOrBlank(q, params, "p.specie.classField", "cls", classField);
        eqOrBlank(q, params, "p.specie.orderField", "ord", orderField);
        eqOrBlank(q, params, "p.specie.family", "fam", family);
        eqOrBlank(q, params, "p.continent", "continent", continent);
        eqOrBlank(q, params, "p.country", "country", country);
        eqOrBlank(q, params, "p.region", "region", region);
        if (EmptyFilter.isEmpty(year)) q.append(" and p.year is null");
        else if (EmptyFilter.year(year) != null) { q.append(" and p.year = :year"); params.and("year", EmptyFilter.year(year)); }
        if (notBlank(startDate)) {
            try { params.and("sd", java.time.LocalDate.parse(startDate)); q.append(" and p.date >= :sd"); }
            catch (Exception ignored) {}
        }
        if (notBlank(endDate)) {
            try { params.and("ed", java.time.LocalDate.parse(endDate)); q.append(" and p.date <= :ed"); }
            catch (Exception ignored) {}
        }
        if (speciesId != null) { q.append(" and p.specie.id = :sid"); params.and("sid", speciesId); }
        if (uploadActionId != null) { q.append(" and p.uploadAction.uploadId = :ua"); params.and("ua", uploadActionId); }
        q.append(" order by p.date desc nulls last, p.id desc");

        PanacheQuery<Photo> query = Photo.find(q.toString(), params);
        // all=true : toute la liste d'un coup (carte, galerie, profil).
        if (all) {
            List<PhotoDto> items = query.list().stream().map(PhotoDto::from).toList();
            return Map.of("items", items, "total", items.size(), "page", 1, "per_page", items.size());
        }
        long total = query.count();
        int safe = Math.min(Math.max(perPage, 1), 500);
        int p = Math.max(page, 1);
        List<PhotoDto> items = query.page(p - 1, safe).list()
            .stream().map(PhotoDto::from).toList();

        return Map.of("items", items, "total", total, "page", p, "per_page", safe);
    }

    @GET
    @Path("/hash")
    public Map<String, Object> hashes(@QueryParam("collection_id") Long collectionId) {
        AppUser user = current.require();
        // collection explicite (propriétaire ou membre), sinon la collection active
        Collection col = collectionId != null
            ? collections.requireAccessible(user, collectionId)
            : collections.requireActive(user);
        List<Object[]> rows = Photo.getEntityManager().createQuery(
            "select p.hash, p.photo from Photo p where p.collection.id = :col",
            Object[].class)
            .setParameter("col", col.id)
            .getResultList();
        List<String> keys = rows.stream()
            .map(r -> stripMediaPrefix((String) r[1], col.id) + ":" + r[0])
            .toList();
        return Map.of("keys", keys);
    }

    private String stripMediaPrefix(String path, Long collectionId) {
        String prefix = "/media/main/images/" + collectionId + "/small/";
        return path != null && path.startsWith(prefix) ? path.substring(prefix.length()) : path;
    }

    /**
     * Épingle une photo : elle devient la vignette de son espèce dans le tableau (une seule
     * photo épinglée par espèce et par collection). Réservé au propriétaire de la collection.
     */
    @PUT
    @Path("/{id}/pin")
    @Transactional
    public Response pin(@PathParam("id") Long id) {
        Photo photo = ownedPhoto(id);
        if (!photo.pinned) {
            Photo.update("pinned = false where collection.id = ?1 and specie.id = ?2 and pinned = true",
                photo.collection.id, photo.specie.id);
            Photo.flush();
            photo.pinned = true;
        }
        return Response.noContent().build();
    }

    /** Retire l'épingle : la vignette redevient la photo la plus récente. */
    @DELETE
    @Path("/{id}/pin")
    @Transactional
    public Response unpin(@PathParam("id") Long id) {
        ownedPhoto(id).pinned = false;
        return Response.noContent().build();
    }

    private Photo ownedPhoto(Long id) {
        AppUser user = current.require();
        CollectionService.denyDemo(user);
        Photo photo = Photo.findById(id);
        if (photo == null) throw new ApiError(404, "not_found", "Photo introuvable");
        collections.requireOwned(user, photo.collection.id);
        return photo;
    }

    private static boolean notBlank(String s) { return s != null && !s.isBlank(); }

    /** `col = :name`, ou « non renseigné » pour la valeur spéciale {@link EmptyFilter#EMPTY}. */
    private static void eqOrBlank(StringBuilder q, Parameters params, String col, String name, String value) {
        if (!notBlank(value)) return;
        if (EmptyFilter.isEmpty(value)) { q.append(" and ").append(EmptyFilter.blank(col)); return; }
        q.append(" and ").append(col).append(" = :").append(name);
        params.and(name, value);
    }
}
