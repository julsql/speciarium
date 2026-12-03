package fr.speciarium.taxonomy;

import fr.speciarium.model.Species;
import fr.speciarium.upload.TaxonomyService;
import fr.speciarium.upload.TaxonomyService.Taxonomy;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.runtime.StartupEvent;
import jakarta.enterprise.event.Observes;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.jboss.logging.Logger;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Renseigne l'embranchement (phylum) des espèces existantes qui n'en ont pas.
 *
 * Pour chaque espèce, la taxonomie est relue par le même chemin que pour une nouvelle
 * espèce (iNaturalist sur le nom latin exact, GBIF en complément). L'embranchement trouvé
 * n'est écrit que si la lignée trouvée concorde avec ce qui est déjà en base : règne,
 * classe, ordre et famille identiques quand ils sont renseignés des deux côtés, et au
 * moins un de ces rangs effectivement comparé. Sinon l'espèce est laissée telle quelle et
 * signalée dans le rapport (à vérifier à la main).
 */
@ApplicationScoped
public class PhylumBackfill {

    private static final Logger LOG = Logger.getLogger(PhylumBackfill.class);

    public enum Outcome { UPDATED, MISMATCH, NOT_FOUND, UNVERIFIABLE, ERROR }

    public record Entry(Long speciesId, String latinName, Outcome outcome, String phylum, String detail) {}

    public record Decision(Outcome outcome, String detail) {}

    /** État du dernier lancement, lu par l'endpoint d'administration. */
    public record Status(boolean running, boolean dryRun, int total, int processed,
                         int updated, List<Entry> entries) {}

    private final TaxonomyService taxonomy;
    private final ExecutorService worker = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "phylum-backfill");
        t.setDaemon(true);
        return t;
    });

    private volatile boolean running;
    private volatile boolean dryRun;
    private volatile int total;
    private volatile int processed;
    private volatile int updated;
    private final List<Entry> entries = Collections.synchronizedList(new ArrayList<>());

    /**
     * Lancement côté serveur, sans session : `SPECIARIUM_BACKFILL_PHYLUM=dry-run` ou `apply`
     * sur le Deployment. Le rapport est écrit dans les logs ; retirer la variable ensuite.
     */
    @ConfigProperty(name = "speciarium.backfill.phylum")
    Optional<String> startupMode;

    @Inject
    public PhylumBackfill(TaxonomyService taxonomy) {
        this.taxonomy = taxonomy;
    }

    void onStart(@Observes StartupEvent ev) {
        String mode = startupMode.map(String::trim).orElse("");
        if (mode.isEmpty()) return;
        boolean dry = !mode.equalsIgnoreCase("apply");
        LOG.infof("Embranchements : rattrapage lancé au démarrage (%s)", dry ? "simulation" : "écriture");
        start(dry, null, 2000);
    }

    @PreDestroy
    void shutdown() {
        worker.shutdownNow();
    }

    /**
     * Compare la lignée trouvée à celle en base. Écart sur un rang renseigné des deux
     * côtés → MISMATCH ; aucun rang comparable → UNVERIFIABLE ; sinon UPDATED.
     */
    public static Decision decide(Species stored, Taxonomy found) {
        if (found == null || blank(found.phylum())) {
            return new Decision(Outcome.NOT_FOUND, "embranchement introuvable");
        }
        String[][] ranks = {
            {"règne", stored.kingdom, found.kingdom()},
            {"classe", stored.classField, found.classField()},
            {"ordre", stored.orderField, found.orderField()},
            {"famille", stored.family, found.family()},
        };
        List<String> mismatches = new ArrayList<>();
        int compared = 0;
        for (String[] r : ranks) {
            if (blank(r[1]) || blank(r[2])) continue;
            compared++;
            if (!norm(r[1]).equals(norm(r[2]))) {
                mismatches.add(r[0] + " : base « " + r[1] + " », trouvé « " + r[2] + " »");
            }
        }
        if (!mismatches.isEmpty()) return new Decision(Outcome.MISMATCH, String.join(" ; ", mismatches));
        if (compared == 0) return new Decision(Outcome.UNVERIFIABLE, "aucun rang à comparer en base");
        return new Decision(Outcome.UPDATED, compared + " rang(s) concordant(s)");
    }

    /**
     * Lance le traitement en arrière-plan. `dryRun` : rien n'est écrit, le rapport dit ce
     * qui le serait. `delayMs` : pause entre deux espèces (iNaturalist : 60 requêtes/min).
     * Renvoie false si un traitement est déjà en cours.
     */
    public synchronized boolean start(boolean dryRun, Integer limit, long delayMs) {
        if (running) return false;
        List<Long> ids = QuarkusTransaction.requiringNew().call(() -> Species.<Species>find(
                "phylum = '' order by latinName").list().stream().map(s -> s.id).toList());
        if (limit != null && limit > 0 && ids.size() > limit) ids = ids.subList(0, limit);
        this.running = true;
        this.dryRun = dryRun;
        this.total = ids.size();
        this.processed = 0;
        this.updated = 0;
        this.entries.clear();
        List<Long> todo = List.copyOf(ids);
        worker.submit(() -> run(todo, delayMs));
        return true;
    }

    public Status status() {
        synchronized (entries) {
            return new Status(running, dryRun, total, processed, updated, List.copyOf(entries));
        }
    }

    private void run(List<Long> ids, long delayMs) {
        LOG.infof("Embranchements : %d espèce(s) à traiter%s", ids.size(), dryRun ? " (simulation)" : "");
        try {
            for (Long id : ids) {
                if (Thread.currentThread().isInterrupted()) break;
                process(id);
                processed++;
                if (delayMs > 0) Thread.sleep(delayMs);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            running = false;
            Map<Outcome, Integer> counts = new TreeMap<>();
            synchronized (entries) { entries.forEach(e -> counts.merge(e.outcome(), 1, Integer::sum)); }
            LOG.infof("Embranchements : terminé, %d/%d traitée(s), %d mise(s) à jour%s, détail %s",
                processed, total, updated, dryRun ? " (simulation)" : "", counts);
        }
    }

    private void process(Long id) {
        Species stored = QuarkusTransaction.requiringNew().call(() -> Species.<Species>findById(id));
        if (stored == null) return;
        try {
            Taxonomy found = taxonomy.lookup(stored.latinName);
            Decision d = decide(stored, found);
            if (d.outcome() == Outcome.UPDATED) {
                if (!dryRun) {
                    QuarkusTransaction.requiringNew().run(() -> {
                        Species s = Species.findById(id);
                        // Jamais d'écrasement : seulement si toujours vide (upload concurrent…).
                        if (s != null && blank(s.phylum)) s.phylum = found.phylum();
                    });
                }
                updated++;
            } else {
                LOG.warnf("Embranchement non écrit pour %s : %s", stored.latinName, d.detail());
            }
            entries.add(new Entry(id, stored.latinName, d.outcome(),
                found == null ? "" : found.phylum(), d.detail()));
        } catch (RuntimeException e) {
            LOG.warnf("Embranchement : erreur pour %s : %s", stored.latinName, e.toString());
            entries.add(new Entry(id, stored.latinName, Outcome.ERROR, "", e.toString()));
        }
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    private static String norm(String s) {
        return s.trim().toLowerCase(Locale.ROOT);
    }
}
