package fr.speciarium.resource;

import fr.speciarium.common.EmptyFilter;
import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.security.CurrentUser;
import fr.speciarium.service.CollectionService;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Port de get_filtered_options : retourne les valeurs distinctes possibles
 * d'un champ, en respectant les autres filtres déjà cochés.
 */
@Path("/api/filter-options")
@Produces(MediaType.APPLICATION_JSON)
public class FilterOptionsResource {

    @Inject CurrentUser current;
    @Inject CollectionService collections;
    @PersistenceContext EntityManager em;

    /** Champ du filtre → colonne JPQL (et nom du paramètre de contexte). */
    private static final Map<String, String> COLUMNS = Map.of(
        "continent", "p.continent",
        "country", "p.country",
        "region", "p.region",
        "year", "p.year",
        "kingdom", "p.specie.kingdom",
        "phylum", "p.specie.phylum",
        "class", "p.specie.classField",
        "order", "p.specie.orderField",
        "family", "p.specie.family");

    /**
     * Valeurs distinctes du champ, compte tenu des autres filtres, et `hasEmpty` : au moins
     * une photo sans valeur pour ce champ (le front propose alors « Non renseigné »).
     */
    @GET
    public Map<String, Object> options(
        @QueryParam("field") String field,
        @QueryParam("continent") String continent,
        @QueryParam("country") String country,
        @QueryParam("region") String region,
        @QueryParam("year") String year,
        @QueryParam("kingdom") String kingdom,
        @QueryParam("phylum") String phylum,
        @QueryParam("class") String classField,
        @QueryParam("order") String orderField
    ) {
        AppUser user = current.require();
        Collection col = collections.requireActive(user);

        String column = field == null ? null : COLUMNS.get(field);
        if (column == null) return Map.of("options", List.of(), "hasEmpty", false);
        boolean numeric = "year".equals(field);

        // Contexte : les autres filtres déjà posés (pas celui du champ demandé).
        StringBuilder ctx = new StringBuilder(" from Photo p where p.collection.id = :col");
        Map<String, Object> params = new HashMap<>();
        params.put("col", col.id);
        Map<String, String> context = new HashMap<>();
        if (continent != null) context.put("continent", continent);
        if (country != null) context.put("country", country);
        if (region != null) context.put("region", region);
        if (kingdom != null) context.put("kingdom", kingdom);
        if (phylum != null) context.put("phylum", phylum);
        if (classField != null) context.put("class", classField);
        if (orderField != null) context.put("order", orderField);
        context.forEach((name, value) -> {
            if (name.equals(field) || value.isBlank()) return;
            String c = COLUMNS.get(name);
            if (EmptyFilter.isEmpty(value)) {
                ctx.append(" and ").append(EmptyFilter.blank(c));
            } else {
                ctx.append(" and ").append(c).append(" = :").append(name);
                params.put(name, value);
            }
        });
        if (!"year".equals(field)) {
            if (EmptyFilter.isEmpty(year)) ctx.append(" and p.year is null");
            else if (EmptyFilter.year(year) != null) { ctx.append(" and p.year = :year"); params.put("year", EmptyFilter.year(year)); }
        }

        String notEmpty = numeric ? column + " is not null"
            : column + " is not null and " + column + " <> ''";
        var query = em.createQuery("select distinct " + column + ctx + " and " + notEmpty
            + " order by " + column);
        params.forEach(query::setParameter);
        @SuppressWarnings("unchecked")
        List<Object> values = query.getResultList();

        String isEmpty = numeric ? column + " is null" : EmptyFilter.blank(column);
        var empty = em.createQuery("select count(p)" + ctx + " and " + isEmpty, Long.class);
        params.forEach(empty::setParameter);
        boolean hasEmpty = empty.getSingleResult() > 0;

        return Map.of("options", values.stream().map(Object::toString).toList(), "hasEmpty", hasEmpty);
    }
}
