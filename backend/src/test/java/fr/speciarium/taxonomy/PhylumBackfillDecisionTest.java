package fr.speciarium.taxonomy;

import fr.speciarium.model.Species;
import fr.speciarium.taxonomy.PhylumBackfill.Outcome;
import fr.speciarium.upload.TaxonomyService.Taxonomy;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PhylumBackfillDecisionTest {

    private static Species stored(String kingdom, String cls, String order, String family) {
        Species s = new Species();
        s.latinName = "Chloris chloris";
        s.kingdom = kingdom; s.classField = cls; s.orderField = order; s.family = family;
        return s;
    }

    private static Taxonomy found(String kingdom, String phylum, String cls, String order, String family) {
        return new Taxonomy("Chloris chloris", "Chloris", "chloris", kingdom, phylum, cls, order, family, "");
    }

    @Test
    void lignee_concordante_ecrite() {
        var d = PhylumBackfill.decide(stored("Animalia", "Aves", "Passeriformes", "Fringillidae"),
            found("Animalia", "Chordata", "Aves", "Passeriformes", "Fringillidae"));
        assertEquals(Outcome.UPDATED, d.outcome());
    }

    @Test
    void casse_et_espaces_ignores() {
        var d = PhylumBackfill.decide(stored("animalia ", "AVES", "", ""),
            found("Animalia", "Chordata", "Aves", "Passeriformes", "Fringillidae"));
        assertEquals(Outcome.UPDATED, d.outcome());
    }

    @Test
    void ecart_sur_un_rang_renseigne_refuse() {
        // Homonyme : même nom latin, autre lignée (ex. un genre végétal et un genre animal)
        var d = PhylumBackfill.decide(stored("Animalia", "Aves", "Passeriformes", "Fringillidae"),
            found("Plantae", "Tracheophyta", "Liliopsida", "Poales", "Poaceae"));
        assertEquals(Outcome.MISMATCH, d.outcome());
        assertTrue(d.detail().contains("règne"));
        assertTrue(d.detail().contains("famille"));
    }

    @Test
    void ecart_de_famille_seule_refuse() {
        var d = PhylumBackfill.decide(stored("Animalia", "Aves", "Passeriformes", "Fringillidae"),
            found("Animalia", "Chordata", "Aves", "Passeriformes", "Passeridae"));
        assertEquals(Outcome.MISMATCH, d.outcome());
    }

    @Test
    void rien_a_comparer_en_base_non_ecrit() {
        var d = PhylumBackfill.decide(stored("", "", "", ""),
            found("Animalia", "Chordata", "Aves", "Passeriformes", "Fringillidae"));
        assertEquals(Outcome.UNVERIFIABLE, d.outcome());
    }

    @Test
    void embranchement_introuvable() {
        var d = PhylumBackfill.decide(stored("Animalia", "Aves", "", ""),
            found("Animalia", "", "Aves", "", ""));
        assertEquals(Outcome.NOT_FOUND, d.outcome());
    }
}
