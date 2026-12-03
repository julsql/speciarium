package fr.speciarium.upload;

import io.agroal.api.AgroalDataSource;
import io.quarkus.runtime.Quarkus;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Élection de l'instance qui traite la file d'upload, via un verrou consultatif
 * Postgres tenu sur une connexion dédiée.
 *
 * <p>Pendant un déploiement progressif, deux backends coexistent quelques secondes :
 * seul le détenteur du verrou accepte et traite les uploads (l'autre répond 503, le
 * client réessaie). À l'arrêt, l'ancienne instance termine ses tâches en cours puis
 * libère le verrou ; la nouvelle le prend et reprend le staging (cf. {@link UploadQueue#resumePending()}).
 */
@ApplicationScoped
public class UploadLeader {

    private static final Logger LOG = Logger.getLogger(UploadLeader.class);
    /** Clé arbitraire, propre à Speciarium (« SPECIUPL »). */
    static final long LOCK_KEY = 0x5350454349_55504CL;

    @Inject AgroalDataSource dataSource;

    @ConfigProperty(name = "speciarium.upload.leader-poll-ms", defaultValue = "2000")
    long pollMs;

    private volatile Connection connection;
    private volatile boolean leader;
    private ScheduledExecutorService ticker;

    public boolean isLeader() {
        return leader;
    }

    /**
     * Tente de prendre le verrou tout de suite, puis toutes les {@code pollMs} ms tant
     * qu'il n'est pas obtenu. {@code onAcquired} est appelé une fois, au moment où
     * l'instance devient leader. Une fois leader, vérifie que la connexion tient : si
     * elle est perdue (verrou relâché par Postgres), l'instance s'arrête pour être
     * relancée proprement plutôt que de risquer deux traitements concurrents.
     */
    public synchronized void start(Runnable onAcquired) {
        if (ticker != null) return;
        // 1re tentative synchrone : une instance seule est leader dès la fin du démarrage.
        tick(onAcquired);
        ticker = Executors.newSingleThreadScheduledExecutor(TaxonomyService.daemon("upload-leader"));
        ticker.scheduleWithFixedDelay(() -> tick(onAcquired), pollMs, pollMs, TimeUnit.MILLISECONDS);
    }

    private void tick(Runnable onAcquired) {
        try {
            if (!leader) {
                if (tryAcquire()) {
                    LOG.info("Leader de la file d'upload : reprise du staging");
                    onAcquired.run();
                }
            } else if (!stillHeld()) {
                LOG.error("Verrou de la file d'upload perdu (connexion Postgres) : arrêt de l'instance");
                leader = false;
                Quarkus.asyncExit(1);
            }
        } catch (Exception e) {
            LOG.warnf("Élection de la file d'upload : %s", e.getMessage());
        }
    }

    synchronized boolean tryAcquire() throws SQLException {
        if (leader) return true;
        if (connection == null || connection.isClosed()) {
            connection = dataSource.getConnection();
            connection.setAutoCommit(true);
        }
        try (PreparedStatement ps = connection.prepareStatement("select pg_try_advisory_lock(?)")) {
            ps.setLong(1, LOCK_KEY);
            try (ResultSet rs = ps.executeQuery()) {
                leader = rs.next() && rs.getBoolean(1);
            }
        }
        return leader;
    }

    private boolean stillHeld() {
        try (PreparedStatement ps = connection.prepareStatement("select 1")) {
            ps.executeQuery().close();
            return true;
        } catch (SQLException e) {
            return false;
        }
    }

    /** Libère le verrou (fermeture de la connexion) : à appeler une fois les tâches arrêtées. */
    public synchronized void release() {
        if (ticker != null) ticker.shutdownNow();
        ticker = null;
        leader = false;
        if (connection != null) {
            try (PreparedStatement ps = connection.prepareStatement("select pg_advisory_unlock_all()")) {
                ps.executeQuery().close();
            } catch (SQLException ignored) {
                // la fermeture de la connexion libère aussi le verrou
            }
            try {
                connection.close();
            } catch (SQLException ignored) {
            }
            connection = null;
        }
    }
}
