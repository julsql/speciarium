package fr.speciarium.retrospective;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.Collection;
import java.util.TreeSet;

/**
 * Séries de semaines consécutives (lundi → dimanche) avec au moins un upload. Les uploads se
 * font par lots : une série en jours retomberait à zéro dès qu'on saute une journée.
 */
public final class Streaks {

    private Streaks() {}

    /** Lundi de la semaine du jour donné. */
    static LocalDate weekOf(LocalDate day) {
        return day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    private static TreeSet<LocalDate> weeks(Collection<LocalDate> days) {
        TreeSet<LocalDate> weeks = new TreeSet<>();
        days.forEach(d -> weeks.add(weekOf(d)));
        return weeks;
    }

    public static int longest(Collection<LocalDate> days) {
        int best = 0;
        int run = 0;
        LocalDate previous = null;
        for (LocalDate w : weeks(days)) {
            run = previous != null && previous.plusWeeks(1).equals(w) ? run + 1 : 1;
            best = Math.max(best, run);
            previous = w;
        }
        return best;
    }

    /**
     * Série en cours : semaines consécutives se terminant cette semaine ou la précédente
     * (une série n'est pas cassée tant que la semaine n'est pas finie).
     */
    public static int current(Collection<LocalDate> days, LocalDate today) {
        LocalDate thisWeek = weekOf(today);
        var desc = weeks(days).headSet(thisWeek, true).descendingSet();
        if (desc.isEmpty() || desc.first().isBefore(thisWeek.minusWeeks(1))) return 0;
        int streak = 0;
        LocalDate expected = desc.first();
        for (LocalDate w : desc) {
            if (!w.equals(expected)) break;
            streak++;
            expected = expected.minusWeeks(1);
        }
        return streak;
    }
}
