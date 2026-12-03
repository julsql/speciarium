package fr.speciarium.common;

import java.text.Normalizer;
import java.util.List;

/**
 * Recherche texte insensible à la casse et aux accents : le terme est normalisé côté Java,
 * la colonne côté Postgres (`unaccent(lower(...))`, extension unaccent).
 */
public final class SearchText {

    private SearchText() {}

    /** Champs (JPQL, alias photo `p`) parcourus par la recherche libre. */
    public static final List<String> JPQL_FIELDS = List.of(
        "p.specie.latinName", "p.specie.frenchName", "p.specie.genus", "p.specie.species",
        "p.specie.kingdom", "p.specie.phylum", "p.specie.classField", "p.specie.orderField", "p.specie.family",
        "p.continent", "p.country", "p.region", "p.details");

    /** Équivalents SQL natifs (alias `s` espèce, `p` photo). */
    public static final List<String> SQL_FIELDS = List.of(
        "s.latin_name", "s.french_name", "s.genus", "s.species",
        "s.kingdom", "s.phylum", "s.class_field", "s.order_field", "s.family",
        "p.continent", "p.country", "p.region", "p.details");

    /** Motif `like` : minuscules, sans accents, entouré de `%`. */
    public static String pattern(String term) {
        return "%" + normalize(term) + "%";
    }

    public static String normalize(String s) {
        String n = Normalizer.normalize(s.toLowerCase(), Normalizer.Form.NFD);
        return n.replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
    }

    public static String sqlCol(String col) {
        return "unaccent(lower(coalesce(" + col + ", '')))";
    }

    public static String jpqlCol(String col) {
        // Type explicite : Hibernate ne connaît pas le type de retour d'unaccent.
        return "cast(function('unaccent', lower(coalesce(" + col + ", ''))) as String)";
    }

    /** Termes séparés par des espaces (tous doivent correspondre). */
    public static String[] terms(String search) {
        return search.trim().split("\\s+");
    }
}
