package fr.speciarium.retrospective;

import java.time.LocalDate;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.TreeSet;

/** Calcul des séries de jours consécutifs avec au moins un upload. */
public final class Streaks {

    private Streaks() {}

    public static int longest(Collection<LocalDate> days) {
        TreeSet<LocalDate> sorted = new TreeSet<>(days);
        int best = 0;
        int run = 0;
        LocalDate previous = null;
        for (LocalDate d : sorted) {
            run = previous != null && previous.plusDays(1).equals(d) ? run + 1 : 1;
            best = Math.max(best, run);
            previous = d;
        }
        return best;
    }

    /**
     * Série en cours : jours consécutifs se terminant aujourd'hui ou hier
     * (une série n'est pas cassée tant que la journée n'est pas finie).
     */
    public static int current(Collection<LocalDate> days, LocalDate today) {
        List<LocalDate> desc = new TreeSet<>(days).descendingSet().stream()
            .filter(d -> !d.isAfter(today))
            .sorted(Comparator.reverseOrder())
            .toList();
        if (desc.isEmpty() || desc.get(0).isBefore(today.minusDays(1))) return 0;
        int streak = 0;
        LocalDate expected = desc.get(0);
        for (LocalDate d : desc) {
            if (!d.equals(expected)) break;
            streak++;
            expected = expected.minusDays(1);
        }
        return streak;
    }
}
