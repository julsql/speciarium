package fr.speciarium.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import fr.speciarium.model.Collection;

import java.time.OffsetDateTime;
import java.util.List;

public record CollectionDto(
    Long id,
    String title,
    Long ownerId,
    String ownerUsername,
    @JsonFormat(shape = JsonFormat.Shape.STRING)
    OffsetDateTime createdAt,
    long photoCount,
    long speciesCount,
    /** Spectateurs (hors propriétaire) ; renseigné uniquement pour le propriétaire. */
    List<String> members
) {
    public static CollectionDto from(Collection c, long photos, long species) {
        return from(c, photos, species, List.of());
    }

    public static CollectionDto from(Collection c, long photos, long species, List<String> members) {
        return new CollectionDto(
            c.id, c.title,
            c.owner != null ? c.owner.id : null,
            c.owner != null ? c.owner.username : null,
            c.createdAt, photos, species, members
        );
    }
}
