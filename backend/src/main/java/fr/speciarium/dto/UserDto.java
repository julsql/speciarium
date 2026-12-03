package fr.speciarium.dto;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.Theme;

public record UserDto(
    Long id,
    String username,
    String email,
    boolean isDemo,
    boolean isStaff,
    Long currentCollectionId,
    String themeName,
    String mapTilesServer,
    java.util.Map<String, Boolean> speciesColumns
) {
    public static UserDto from(AppUser u) {
        return new UserDto(
            u.id,
            u.username,
            u.email,
            u.isDemo,
            u.isStaff,
            u.currentCollection != null ? u.currentCollection.id : null,
            Theme.effectiveName(u.theme),
            u.mapTiles != null ? u.mapTiles.server : null,
            u.speciesColumns != null ? u.speciesColumns : java.util.Map.of()
        );
    }
}
