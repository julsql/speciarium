package fr.speciarium.retrospective;

import java.util.List;

public record RetrospectiveDto(
    int year,
    String username,
    long totalPhotos,
    int longestStreak,
    int currentStreak,
    List<LocationCount> topLocations,
    List<ClassCount> topClasses,
    CommonUser topCommonUser,
    List<MonthCount> photosPerMonth,
    String shareToken
) {
    public record LocationCount(String locationName, long count) {}
    public record ClassCount(String className, long count) {}
    public record MonthCount(int month, long count) {}
    public record CommonUser(String username, int commonSpeciesCount, int commonCountriesCount) {}

    /** Version publique : sans le jeton de partage. */
    public RetrospectiveDto withoutToken() {
        return new RetrospectiveDto(year, username, totalPhotos, longestStreak, currentStreak,
            topLocations, topClasses, topCommonUser, photosPerMonth, null);
    }
}
