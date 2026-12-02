package fr.speciarium.retrospective;

import java.time.LocalDate;
import java.time.Month;
import java.time.OffsetDateTime;
import java.time.ZoneId;

/** Règles de calendrier de la rétrospective annuelle (fuseau Europe/Paris). */
public final class RetrospectivePeriod {

    public static final ZoneId ZONE = ZoneId.of("Europe/Paris");

    private RetrospectivePeriod() {}

    public static LocalDate today() {
        return LocalDate.now(ZONE);
    }

    /** La rétrospective est mise en avant du 1er décembre au 1er janvier inclus. */
    public static boolean isSeason(LocalDate d) {
        return d.getMonth() == Month.DECEMBER || (d.getMonth() == Month.JANUARY && d.getDayOfMonth() == 1);
    }

    /** Le 1er janvier, on présente encore l'année qui vient de s'achever. */
    public static int year(LocalDate d) {
        return d.getMonth() == Month.JANUARY && d.getDayOfMonth() == 1 ? d.getYear() - 1 : d.getYear();
    }

    public static OffsetDateTime start(int year) {
        return LocalDate.of(year, 1, 1).atStartOfDay(ZONE).toOffsetDateTime();
    }

    /** Borne exclusive. */
    public static OffsetDateTime end(int year) {
        return start(year + 1);
    }
}
