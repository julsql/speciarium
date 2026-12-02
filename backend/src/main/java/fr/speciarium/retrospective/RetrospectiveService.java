package fr.speciarium.retrospective;

import fr.speciarium.model.AppUser;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import fr.speciarium.retrospective.RetrospectiveDto.ClassCount;
import fr.speciarium.retrospective.RetrospectiveDto.CommonUser;
import fr.speciarium.retrospective.RetrospectiveDto.LocationCount;
import fr.speciarium.retrospective.RetrospectiveDto.MonthCount;

/** Port de `get_year_retrospective_user` (Django). */
@ApplicationScoped
public class RetrospectiveService {

    static final int TOP_LIMIT = 5;
    static final String UNSPECIFIED = "Non spécifié";

    @Inject EntityManager em;

    /** Ligne de photo de l'année : uploader, date d'upload, lieu et taxonomie. */
    record Row(Long uploaderId, OffsetDateTime uploadedAt, String continent, String country, String region,
               Long speciesId, String genus, String family, String order, String className, String kingdom) {

        LocalDate day() {
            return uploadedAt.atZoneSameInstant(RetrospectivePeriod.ZONE).toLocalDate();
        }

        String locationName() {
            if (region != null && !region.isBlank()) return region;
            if (country != null && !country.isBlank()) return country;
            return UNSPECIFIED;
        }
    }

    public RetrospectiveDto compute(AppUser user, int year, LocalDate today) {
        // Photos des collections possédées, datées par leur upload (comme côté Django).
        List<Row> owned = rows("p.collection.owner.id = :uid", Map.of("uid", user.id), year);

        Set<LocalDate> days = owned.stream().map(Row::day).collect(Collectors.toSet());

        return new RetrospectiveDto(
            year,
            user.username,
            owned.size(),
            Streaks.longest(days),
            Streaks.current(days, today),
            topLocations(owned),
            topClasses(owned),
            topCommonUser(user, year),
            perMonth(owned),
            user.retrospectiveShareToken
        );
    }

    static List<LocationCount> topLocations(List<Row> rows) {
        // Regroupement (pays, région) : une même région dans deux pays reste distincte.
        Map<List<String>, Long> counts = new LinkedHashMap<>();
        Map<List<String>, String> names = new HashMap<>();
        for (Row r : rows) {
            List<String> key = List.of(nz(r.country()), nz(r.region()));
            counts.merge(key, 1L, Long::sum);
            names.putIfAbsent(key, r.locationName());
        }
        return counts.entrySet().stream()
            .sorted(Map.Entry.<List<String>, Long>comparingByValue().reversed()
                .thenComparing(e -> names.get(e.getKey())))
            .limit(TOP_LIMIT)
            .map(e -> new LocationCount(names.get(e.getKey()), e.getValue()))
            .toList();
    }

    static List<ClassCount> topClasses(List<Row> rows) {
        return rows.stream()
            .map(Row::className)
            .filter(c -> c != null && !c.isBlank())
            .collect(Collectors.groupingBy(c -> c, Collectors.counting()))
            .entrySet().stream()
            .sorted(Map.Entry.<String, Long>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()))
            .limit(TOP_LIMIT)
            .map(e -> new ClassCount(e.getKey(), e.getValue()))
            .toList();
    }

    /** Les 12 mois, y compris ceux sans photo, pour un graphique lisible. */
    static List<MonthCount> perMonth(List<Row> rows) {
        long[] counts = new long[12];
        rows.forEach(r -> counts[r.uploadedAt().atZoneSameInstant(RetrospectivePeriod.ZONE).getMonthValue() - 1]++);
        List<MonthCount> out = new ArrayList<>(12);
        for (int m = 0; m < 12; m++) out.add(new MonthCount(m + 1, counts[m]));
        return out;
    }

    CommonUser topCommonUser(AppUser user, int year) {
        // Photos de l'année dans les collections auxquelles l'utilisateur a accès.
        List<Row> visible = rows(
            "exists (select 1 from CollectionAccount ca where ca.collection = p.collection and ca.user.id = :uid)",
            Map.of("uid", user.id), year);
        Map<Long, List<Row>> byUploader = visible.stream()
            .filter(r -> r.uploaderId() != null)
            .collect(Collectors.groupingBy(Row::uploaderId));
        List<Row> mine = byUploader.get(user.id);
        if (mine == null) return null;

        @SuppressWarnings("unchecked")
        List<Object[]> candidates = em.createQuery(
            "select distinct ca.user.id, ca.user.username from CollectionAccount ca " +
            "where ca.user.id <> :uid and ca.collection.id in " +
            "(select ca2.collection.id from CollectionAccount ca2 where ca2.user.id = :uid)")
            .setParameter("uid", user.id)
            .getResultList();

        Similarity.Profile me = profile(mine);
        record Scored(CommonUser user, double score) {}
        return candidates.stream()
            .filter(c -> byUploader.containsKey((Long) c[0]))
            .map(c -> {
                Similarity.Profile other = profile(byUploader.get((Long) c[0]));
                return new Scored(new CommonUser(
                    (String) c[1],
                    Similarity.intersectionSize(me.get("species"), other.get("species")),
                    Similarity.intersectionSize(me.get("country"), other.get("country"))
                ), Similarity.score(me, other));
            })
            .filter(s -> s.score() > 0)
            .max(Comparator.comparingDouble(Scored::score).thenComparing(s -> s.user().username(), Comparator.reverseOrder()))
            .map(Scored::user)
            .orElse(null);
    }

    static Similarity.Profile profile(List<Row> rows) {
        Similarity.Profile p = new Similarity.Profile();
        for (Row r : rows) {
            p.add("species", r.speciesId()).add("genus", r.genus()).add("family", r.family())
             .add("order", r.order()).add("class", r.className()).add("kingdom", r.kingdom())
             .add("region", r.region()).add("country", r.country()).add("continent", r.continent());
        }
        return p;
    }

    private List<Row> rows(String where, Map<String, Object> params, int year) {
        var query = em.createQuery(
            "select new fr.speciarium.retrospective.RetrospectiveService$Row(" +
            "  ua.user.id, ua.createdAt, p.continent, p.country, p.region," +
            "  s.id, s.genus, s.family, s.orderField, s.classField, s.kingdom) " +
            "from Photo p join p.uploadAction ua join p.specie s " +
            "where " + where + " and ua.createdAt >= :start and ua.createdAt < :end", Row.class)
            .setParameter("start", RetrospectivePeriod.start(year))
            .setParameter("end", RetrospectivePeriod.end(year));
        params.forEach(query::setParameter);
        return query.getResultList();
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}
