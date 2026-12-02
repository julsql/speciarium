package fr.speciarium.retrospective;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class StreaksTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 2);

    private static LocalDate d(int daysAgo) {
        return TODAY.minusDays(daysAgo);
    }

    @Test
    void longest_vide_vaut_zero() {
        assertEquals(0, Streaks.longest(List.of()));
    }

    @Test
    void longest_un_seul_jour_vaut_un() {
        assertEquals(1, Streaks.longest(List.of(d(10))));
    }

    @Test
    void longest_prend_la_plus_longue_serie_et_ignore_les_doublons() {
        assertEquals(3, Streaks.longest(List.of(d(20), d(19), d(18), d(18), d(10), d(9))));
    }

    @Test
    void current_serie_jusqu_a_aujourd_hui() {
        assertEquals(3, Streaks.current(List.of(d(0), d(1), d(2), d(5)), TODAY));
    }

    @Test
    void current_serie_terminee_hier_reste_en_cours() {
        assertEquals(2, Streaks.current(List.of(d(1), d(2)), TODAY));
    }

    @Test
    void current_trou_d_un_jour_casse_la_serie() {
        assertEquals(1, Streaks.current(List.of(d(0), d(2)), TODAY));
    }

    @Test
    void current_dernier_upload_trop_ancien_vaut_zero() {
        assertEquals(0, Streaks.current(List.of(d(2), d(3)), TODAY));
        assertEquals(0, Streaks.current(List.of(), TODAY));
    }
}
