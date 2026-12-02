package fr.speciarium.collection;

import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;

class CleanPlanTest {

    @Test
    void ecarts_fichiers_base() {
        CleanPlan plan = CleanPlan.compute(
            Set.of("ok.jpg", "orphelin.jpg", "vignette-seule.jpg"),
            Set.of("ok.jpg", "orphelin.jpg", "small-seule.jpg"),
            Set.of("ok.jpg", "sans-fichier.jpg"));
        assertEquals(Set.of("vignette-seule.jpg", "small-seule.jpg", "orphelin.jpg"), plan.filesToDelete());
        assertEquals(Set.of("sans-fichier.jpg"), plan.rowsToDelete());
    }

    @Test
    void rien_a_faire() {
        CleanPlan plan = CleanPlan.compute(Set.of("a.jpg"), Set.of("a.jpg"), Set.of("a.jpg"));
        assertEquals(Set.of(), plan.allPaths());
    }
}
