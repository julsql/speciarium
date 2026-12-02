package fr.speciarium.retrospective;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Score de proximité entre deux naturalistes (« la paire parfaite ») :
 * somme pondérée des indices de Jaccard sur la taxonomie et les lieux.
 */
public final class Similarity {

    public static final Map<String, Integer> WEIGHTS;

    static {
        Map<String, Integer> w = new LinkedHashMap<>();
        w.put("species", 6);
        w.put("genus", 5);
        w.put("family", 4);
        w.put("order", 3);
        w.put("class", 2);
        w.put("kingdom", 1);
        w.put("region", 3);
        w.put("country", 2);
        w.put("continent", 1);
        WEIGHTS = Map.copyOf(w);
    }

    private Similarity() {}

    /** Profil : pour chaque champ, l'ensemble des valeurs non vides observées. */
    public static final class Profile {
        private final Map<String, Set<String>> values = new LinkedHashMap<>();

        public Profile add(String field, Object value) {
            if (value == null) return this;
            String v = Objects.toString(value);
            if (v.isBlank()) return this;
            values.computeIfAbsent(field, k -> new HashSet<>()).add(v);
            return this;
        }

        public Set<String> get(String field) {
            return values.getOrDefault(field, Set.of());
        }

        public boolean isEmpty() {
            return values.isEmpty();
        }
    }

    public static double score(Profile a, Profile b) {
        double score = 0;
        for (Map.Entry<String, Integer> e : WEIGHTS.entrySet()) {
            Set<String> union = new HashSet<>(a.get(e.getKey()));
            union.addAll(b.get(e.getKey()));
            if (union.isEmpty()) continue;
            score += e.getValue() * (double) intersectionSize(a.get(e.getKey()), b.get(e.getKey())) / union.size();
        }
        return score;
    }

    public static int intersectionSize(Set<String> a, Set<String> b) {
        Set<String> inter = new HashSet<>(a);
        inter.retainAll(b);
        return inter.size();
    }
}
