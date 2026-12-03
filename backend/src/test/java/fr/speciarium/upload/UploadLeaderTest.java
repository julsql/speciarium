package fr.speciarium.upload;

import io.agroal.api.AgroalDataSource;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@QuarkusTest
class UploadLeaderTest {

    @Inject UploadLeader leader;
    @Inject UploadQueue queue;
    @Inject AgroalDataSource dataSource;

    private UploadLeader secondInstance() {
        UploadLeader other = new UploadLeader();
        other.dataSource = dataSource;
        other.pollMs = 50;
        return other;
    }

    @Test
    void une_seule_instance_tient_la_file_d_upload() throws Exception {
        // L'application de test est seule : elle est leader et accepte les uploads.
        assertTrue(leader.isLeader());
        assertTrue(queue.accepting());

        // Une seconde instance (autre connexion) ne peut pas prendre le verrou.
        UploadLeader other = secondInstance();
        try {
            assertFalse(other.tryAcquire());
            assertFalse(other.isLeader());
        } finally {
            other.release();
        }
    }

    @Test
    void le_verrou_libere_est_repris_par_l_instance_suivante() throws Exception {
        UploadLeader first = secondInstance();
        UploadLeader second = secondInstance();
        try {
            // Le leader de l'app tient le verrou : on le libère le temps du test.
            leader.release();
            assertTrue(first.tryAcquire());
            assertFalse(second.tryAcquire());
            first.release();
            assertTrue(second.tryAcquire());
        } finally {
            first.release();
            second.release();
            // L'app redevient leader (sans relancer la reprise du staging).
            leader.tryAcquire();
        }
    }
}
