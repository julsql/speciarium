package fr.speciarium.upload;

/** Chemin relatif fourni par le client qui sortirait du dossier cible. */
public class UnsafePathException extends IllegalArgumentException {
    public UnsafePathException(String path) {
        super("Chemin de fichier invalide : " + path);
    }
}
