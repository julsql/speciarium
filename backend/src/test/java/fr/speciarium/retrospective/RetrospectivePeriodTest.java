package fr.speciarium.retrospective;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;

class RetrospectivePeriodTest {

    @Test
    void saison_du_1er_decembre_au_1er_janvier_inclus() {
        assertFalse(RetrospectivePeriod.isSeason(LocalDate.of(2026, 11, 30)));
        assertTrue(RetrospectivePeriod.isSeason(LocalDate.of(2026, 12, 1)));
        assertTrue(RetrospectivePeriod.isSeason(LocalDate.of(2026, 12, 31)));
        assertTrue(RetrospectivePeriod.isSeason(LocalDate.of(2027, 1, 1)));
        assertFalse(RetrospectivePeriod.isSeason(LocalDate.of(2027, 1, 2)));
    }

    @Test
    void le_1er_janvier_presente_l_annee_precedente() {
        assertEquals(2026, RetrospectivePeriod.year(LocalDate.of(2026, 12, 2)));
        assertEquals(2026, RetrospectivePeriod.year(LocalDate.of(2027, 1, 1)));
        assertEquals(2027, RetrospectivePeriod.year(LocalDate.of(2027, 1, 2)));
    }

    @Test
    void fenetre_en_heure_de_paris() {
        assertEquals("2026-01-01T00:00+01:00", RetrospectivePeriod.start(2026).toString());
        assertEquals(RetrospectivePeriod.start(2027), RetrospectivePeriod.end(2026));
    }
}
