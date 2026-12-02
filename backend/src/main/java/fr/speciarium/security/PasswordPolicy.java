package fr.speciarium.security;

import java.util.Locale;

/** Règles de mot de passe inspirées des validateurs Django par défaut. */
public final class PasswordPolicy {

    public static final int MIN_LENGTH = 8;

    private PasswordPolicy() {}

    /** @return un message d'erreur en français, ou null si le mot de passe est acceptable. */
    public static String validate(String password, String username) {
        if (password == null || password.length() < MIN_LENGTH) {
            return "Ce mot de passe est trop court. Il doit contenir au moins " + MIN_LENGTH + " caractères.";
        }
        if (password.chars().allMatch(Character::isDigit)) {
            return "Ce mot de passe est entièrement numérique.";
        }
        if (username != null && !username.isBlank()
            && password.toLowerCase(Locale.ROOT).contains(username.toLowerCase(Locale.ROOT))) {
            return "Le mot de passe est trop semblable au nom d'utilisateur.";
        }
        return null;
    }
}
