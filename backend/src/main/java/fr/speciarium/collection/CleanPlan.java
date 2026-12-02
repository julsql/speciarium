package fr.speciarium.collection;

import java.util.Set;
import java.util.TreeSet;

/**
 * Écarts entre les fichiers d'une collection (vignettes / small) et la base :
 * port de `clean_database_view` (Django). Chemins relatifs au dossier de taille.
 */
public record CleanPlan(Set<String> filesToDelete, Set<String> rowsToDelete) {

    public static CleanPlan compute(Set<String> thumbnails, Set<String> smalls, Set<String> inDatabase) {
        Set<String> both = new TreeSet<>(thumbnails);
        both.retainAll(smalls);

        // Fichier présent dans une seule taille, ou dans les deux mais inconnu de la base.
        Set<String> files = new TreeSet<>(thumbnails);
        files.addAll(smalls);
        files.removeAll(both);
        both.stream().filter(p -> !inDatabase.contains(p)).forEach(files::add);

        // Ligne en base sans ses deux fichiers.
        Set<String> rows = new TreeSet<>(inDatabase);
        rows.removeAll(both);
        return new CleanPlan(files, rows);
    }

    public Set<String> allPaths() {
        Set<String> all = new TreeSet<>(filesToDelete);
        all.addAll(rowsToDelete);
        return all;
    }
}
