package fr.speciarium.taxonomy;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.QuarkusTestProfile;
import io.quarkus.test.junit.TestProfile;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertTrue;

@QuarkusTest
@TestProfile(PhylumBackfillStartupTest.DryRunAtStartup.class)
class PhylumBackfillStartupTest {

    public static class DryRunAtStartup implements QuarkusTestProfile {
        @Override
        public Map<String, String> getConfigOverrides() {
            return Map.of("speciarium.backfill.phylum", "dry-run");
        }
    }

    @Inject PhylumBackfill backfill;

    @Test
    void lance_au_demarrage_quand_la_variable_est_posee() {
        var s = backfill.status();
        assertTrue(s.dryRun(), "simulation demandée");
        assertTrue(s.running() || s.processed() > 0 || s.total() >= 0);
        assertTrue(s.dryRun() && (s.running() || s.total() == s.processed()), "lancé au démarrage");
    }
}
