package fr.speciarium.retrospective;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class StreaksTest {

    /** Mercredi. */
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 2);
    /** Lundi de cette semaine. */
    private static final LocalDate MONDAY = LocalDate.of(2026, 11, 30);

    /** Un jour de la semaine située `weeksAgo` semaines avant celle d'aujourd'hui. */
    private static LocalDate w(int weeksAgo, int dayOfWeek) {
        return MONDAY.minusWeeks(weeksAgo).plusDays(dayOfWeek);
    }

    @Test
    void longest_vide_vaut_zero() {
        assertEquals(0, Streaks.longest(List.of()));
    }

    @Test
    void plusieurs_jours_d_une_meme_semaine_comptent_pour_une() {
        assertEquals(1, Streaks.longest(List.of(w(3, 0), w(3, 1), w(3, 6))));
    }

    @Test
    void dimanche_puis_lundi_font_deux_semaines_consecutives() {
        assertEquals(2, Streaks.longest(List.of(w(5, 6), w(4, 0))));
    }

    @Test
    void longest_retient_la_plus_longue_serie_de_semaines() {
        assertEquals(3, Streaks.longest(List.of(w(10, 2), w(9, 4), w(8, 0), w(6, 1), w(5, 1))));
    }

    @Test
    void current_inclut_la_semaine_en_cours() {
        assertEquals(3, Streaks.current(List.of(w(0, 0), w(1, 3), w(2, 6), w(4, 0)), TODAY));
    }

    @Test
    void current_pas_cassee_si_rien_encore_cette_semaine() {
        assertEquals(2, Streaks.current(List.of(w(1, 0), w(2, 0)), TODAY));
    }

    @Test
    void current_cassee_apres_une_semaine_entiere_sans_upload() {
        assertEquals(0, Streaks.current(List.of(w(2, 0), w(3, 0)), TODAY));
        assertEquals(0, Streaks.current(List.of(), TODAY));
    }

    @Test
    void current_ignore_les_jours_futurs() {
        assertEquals(1, Streaks.current(List.of(w(0, 1), w(1, 0).plusYears(1)), TODAY));
    }
}
