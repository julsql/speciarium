package fr.speciarium.retrospective;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class SimilarityTest {

    @Test
    void profils_identiques_atteignent_le_score_maximal() {
        Similarity.Profile a = new Similarity.Profile().add("species", 1).add("country", "France");
        Similarity.Profile b = new Similarity.Profile().add("species", 1).add("country", "France");
        assertEquals(6 + 2, Similarity.score(a, b), 1e-9);
    }

    @Test
    void jaccard_pondere_par_champ() {
        Similarity.Profile a = new Similarity.Profile().add("species", 1).add("species", 2);
        Similarity.Profile b = new Similarity.Profile().add("species", 2).add("species", 3);
        // |{2}| / |{1,2,3}| × 6
        assertEquals(2.0, Similarity.score(a, b), 1e-9);
    }

    @Test
    void valeurs_vides_ignorees() {
        Similarity.Profile a = new Similarity.Profile().add("region", "").add("region", null);
        assertEquals(0, a.get("region").size());
        assertEquals(0, Similarity.score(a, new Similarity.Profile()), 1e-9);
    }
}
