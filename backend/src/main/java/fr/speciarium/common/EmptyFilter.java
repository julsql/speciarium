package fr.speciarium.common;

/**
 * Valeur spéciale d'un filtre : « non renseigné » (règne, embranchement, classe, ordre,
 * famille, lieu ou année vide). Envoyée telle quelle dans l'URL par le front.
 */
public final class EmptyFilter {

    public static final String EMPTY = "__empty__";

    private EmptyFilter() {}

    public static boolean isEmpty(String value) {
        return EMPTY.equals(value);
    }

    /** Condition « vide » sur une colonne texte (null ou chaîne vide). */
    public static String blank(String col) {
        return "coalesce(" + col + ", '') = ''";
    }

    /** Année d'un filtre : null si absente, invalide ou « vide » (traité à part). */
    public static Integer year(String value) {
        if (value == null || value.isBlank() || isEmpty(value)) return null;
        try {
            return Integer.valueOf(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
