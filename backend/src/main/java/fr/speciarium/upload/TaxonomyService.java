package fr.speciarium.upload;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.jboss.logging.Logger;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Port de info_species.py : taxon iNaturalist exact (nom accepté ou terme trouvé),
 * lignée via /taxa/{id}, puis GBIF backbone (indice de règne) pour combler les trous.
 *
 * Les appels réseau passent par {@link TaxonomyApi} ; les noms résolus sans erreur
 * sont gardés dans un cache mémoire borné. Une erreur réseau (timeout…) donne une
 * taxonomie vide pour les rangs concernés, jamais une exception.
 */
@ApplicationScoped
public class TaxonomyService {

    private static final Logger LOG = Logger.getLogger(TaxonomyService.class);
    static final int CACHE_SIZE = 2000;
    static final int PARALLELISM = 4;
    private static final String[] RANKS = {"kingdom", "phylum", "class", "order", "family"};

    /** iconic taxon iNaturalist → règne GBIF (lève les homonymies inter-règnes). */
    static final Map<String, String> ICONIC_TAXON_TO_KINGDOM = Map.ofEntries(
        Map.entry("Actinopterygii", "Animalia"),
        Map.entry("Amphibia", "Animalia"),
        Map.entry("Animalia", "Animalia"),
        Map.entry("Arachnida", "Animalia"),
        Map.entry("Aves", "Animalia"),
        Map.entry("Insecta", "Animalia"),
        Map.entry("Mammalia", "Animalia"),
        Map.entry("Mollusca", "Animalia"),
        Map.entry("Reptilia", "Animalia"),
        Map.entry("Bacteria", "Bacteria"),
        Map.entry("Chromista", "Chromista"),
        Map.entry("Fungi", "Fungi"),
        Map.entry("Plantae", "Plantae"),
        Map.entry("Protozoa", "Protozoa"));

    public record Taxonomy(
        String latinName,
        String genus,
        String species,
        String kingdom,
        String phylum,
        String classField,
        String orderField,
        String family,
        String frenchName
    ) {}

    private final TaxonomyApi api;
    private final Map<String, Taxonomy> cache = Collections.synchronizedMap(
        new LinkedHashMap<>(64, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, Taxonomy> eldest) {
                return size() > CACHE_SIZE;
            }
        });
    private final ExecutorService pool = Executors.newFixedThreadPool(PARALLELISM, daemon("taxonomy"));

    @Inject
    public TaxonomyService(TaxonomyApi api) {
        this.api = api;
    }

    @PreDestroy
    void shutdown() {
        pool.shutdownNow();
    }

    /** Taxonomie d'un nom latin (cache puis réseau). */
    public Taxonomy lookup(String latinName) {
        Taxonomy cached = cache.get(latinName);
        if (cached != null) return cached;
        Lookup lookup = new Lookup(latinName);
        Taxonomy result = lookup.run();
        if (!lookup.failed) cache.put(latinName, result);
        return result;
    }

    /** Résout des noms distincts en parallèle (borné à {@value #PARALLELISM}). */
    public Map<String, Taxonomy> resolveAll(Collection<String> latinNames) {
        Map<String, Future<Taxonomy>> futures = new LinkedHashMap<>();
        for (String name : new LinkedHashSet<>(latinNames)) {
            futures.put(name, pool.submit(() -> lookup(name)));
        }
        Map<String, Taxonomy> result = new HashMap<>();
        for (var entry : futures.entrySet()) {
            try {
                // borne haute : 3 appels de 15 s au plus par nom, plus l'attente dans la file
                result.put(entry.getKey(), entry.getValue().get(5, TimeUnit.MINUTES));
            } catch (Exception e) {
                LOG.warnf("Résolution taxonomique abandonnée pour %s : %s", entry.getKey(), e.toString());
                result.put(entry.getKey(), empty(entry.getKey()));
            }
        }
        return result;
    }

    boolean isCached(String latinName) {
        return cache.containsKey(latinName);
    }

    static Taxonomy empty(String latinName) {
        String[] parts = latinName.split(" ");
        return new Taxonomy(latinName, parts[0], parts.length > 1 ? parts[1] : "", "", "", "", "", "", "");
    }

    /** « Genre x » désigne une espèce indéterminée : on interroge le genre seul. */
    static String normalizeQueryName(String latinName) {
        String[] parts = latinName.split(" ");
        if (parts.length > 1 && parts[1].equalsIgnoreCase("x")) return parts[0];
        return latinName;
    }

    /** Une résolution ; `failed` indique une erreur réseau (résultat non mis en cache). */
    private final class Lookup {
        private final String latinName;
        boolean failed;

        Lookup(String latinName) {
            this.latinName = latinName;
        }

        Taxonomy run() {
            JsonNode taxon = null;
            try {
                taxon = inaturalistTaxon();
            } catch (Exception e) {
                fail("iNaturalist", e);
            }

            String[] ranks = new String[RANKS.length];
            java.util.Arrays.fill(ranks, "");
            try {
                ranks = inaturalistRanks(taxon);
            } catch (Exception e) {
                fail("iNaturalist /taxa/{id}", e);
            }

            if (List.of(ranks).contains("")) {
                try {
                    String[] gbif = gbifRanks(kingdomHint(taxon));
                    for (int i = 0; i < ranks.length; i++) {
                        if (ranks[i].isEmpty()) ranks[i] = gbif[i];
                    }
                } catch (Exception e) {
                    fail("GBIF", e);
                }
            }

            Taxonomy base = empty(latinName);
            return new Taxonomy(latinName, base.genus(), base.species(),
                ranks[0], ranks[1], ranks[2], ranks[3], ranks[4], commonName(taxon));
        }

        private void fail(String source, Exception e) {
            failed = true;
            LOG.warnf("%s indisponible pour %s : %s", source, latinName, e.toString());
        }

        /** Correspondance exacte sur `name` ou `matched_term` (l'API trie par popularité). */
        private JsonNode inaturalistTaxon() throws Exception {
            String query = normalizeQueryName(latinName);
            JsonNode response = api.inaturalistSearch(query);
            String expected = query.toLowerCase(Locale.ROOT);
            for (JsonNode taxon : iterable(response == null ? null : response.get("results"))) {
                for (String field : new String[]{"name", "matched_term"}) {
                    String value = text(taxon, field);
                    if (!value.isEmpty() && value.toLowerCase(Locale.ROOT).equals(expected)) return taxon;
                }
            }
            LOG.warnf("Aucun taxon iNaturalist pour %s", latinName);
            return null;
        }

        private String[] inaturalistRanks(JsonNode taxon) throws Exception {
            String[] ranks = new String[RANKS.length];
            java.util.Arrays.fill(ranks, "");
            if (taxon == null || !taxon.hasNonNull("id")) return ranks;
            JsonNode response = api.inaturalistTaxon(taxon.get("id").asLong());
            JsonNode results = response == null ? null : response.get("results");
            if (results == null || !results.isArray() || results.isEmpty()) return ranks;
            JsonNode self = results.get(0);
            Map<String, String> byRank = new HashMap<>();
            for (JsonNode step : iterable(self.get("ancestors"))) byRank.put(text(step, "rank"), text(step, "name"));
            // le taxon lui-même compte : une recherche par genre ou par famille s'arrête là
            byRank.put(text(self, "rank"), text(self, "name"));
            for (int i = 0; i < RANKS.length; i++) ranks[i] = byRank.getOrDefault(RANKS[i], "");
            return ranks;
        }

        private String[] gbifRanks(String kingdomHint) throws Exception {
            JsonNode usage = selectGbifUsage(
                api.gbifMatch(normalizeQueryName(latinName), kingdomHint), kingdomHint);
            String[] ranks = new String[RANKS.length];
            java.util.Arrays.fill(ranks, "");
            if (usage == null) return ranks;
            for (int i = 0; i < RANKS.length; i++) ranks[i] = text(usage, RANKS[i]);
            return ranks;
        }
    }

    /**
     * Port de select_gbif_usage : écarte les matchType NONE, départage avec le
     * règne attendu, puis meilleure confiance (à égalité, plus petit usageKey).
     */
    static JsonNode selectGbifUsage(JsonNode match, String kingdomHint) {
        if (match == null || match.isNull() || match.isEmpty()) return null;
        List<JsonNode> candidates = new ArrayList<>();
        List<JsonNode> all = new ArrayList<>();
        all.add(match);
        iterable(match.get("alternatives")).forEach(all::add);
        for (JsonNode c : all) {
            String type = text(c, "matchType");
            if (!type.isEmpty() && !type.equals("NONE")) candidates.add(c);
        }
        if (kingdomHint != null) {
            List<JsonNode> expected = candidates.stream()
                .filter(c -> kingdomHint.equals(text(c, "kingdom"))).toList();
            if (!expected.isEmpty()) candidates = expected;
        }
        if (candidates.isEmpty()) return null;
        if (candidates.size() > 1) {
            Set<String> kingdoms = new TreeSet<>();
            candidates.forEach(c -> kingdoms.add(text(c, "kingdom").isEmpty() ? "?" : text(c, "kingdom")));
            LOG.warnf("Plusieurs taxons GBIF pour %s : %s", text(match, "canonicalName"), kingdoms);
        }
        return candidates.stream()
            .max(Comparator.<JsonNode>comparingDouble(c -> c.path("confidence").asDouble(0))
                .thenComparingLong(c -> -c.path("usageKey").asLong(0)))
            .orElse(null);
    }

    static String kingdomHint(JsonNode taxon) {
        if (taxon == null) return null;
        return ICONIC_TAXON_TO_KINGDOM.get(text(taxon, "iconic_taxon_name"));
    }

    static String commonName(JsonNode taxon) {
        if (taxon == null) return "";
        String preferred = text(taxon, "preferred_common_name");
        return preferred.isEmpty() ? text(taxon, "english_common_name") : preferred;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node == null ? null : node.get(field);
        return value == null || value.isNull() ? "" : value.asText();
    }

    private static Iterable<JsonNode> iterable(JsonNode array) {
        return array != null && array.isArray() ? array : List.of();
    }

    static java.util.concurrent.ThreadFactory daemon(String prefix) {
        AtomicInteger n = new AtomicInteger();
        return r -> {
            Thread t = new Thread(r, prefix + "-" + n.incrementAndGet());
            t.setDaemon(true);
            return t;
        };
    }
}
