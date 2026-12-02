package fr.speciarium.common;

import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.util.Map;

/** Erreur métier sérialisée en `{ "error": code, "message": texte FR }`. */
public class ApiError extends WebApplicationException {

    public ApiError(int status, String code, String message) {
        super(message, Response.status(status)
            .type(MediaType.APPLICATION_JSON)
            .entity(Map.of("error", code, "message", message))
            .build());
    }

    public static ApiError demo() {
        return new ApiError(403, "demo_user_forbidden", "Action non autorisée pour l'utilisateur témoin.");
    }

    public static ApiError notOwner() {
        return new ApiError(403, "not_owner", "Action réservée au propriétaire de la collection.");
    }
}
