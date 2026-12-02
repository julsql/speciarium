package fr.speciarium.model;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;

@Entity
@Table(name = "main_theme")
public class Theme extends PanacheEntityBase {

    /** Thème « modern » de l'app Django : masqué et traité comme le thème clair. */
    public static final String LEGACY = "modern";
    public static final String DEFAULT = "default";

    /** Nom du thème réellement appliqué (aucun thème ou ancien thème → thème par défaut). */
    public static String effectiveName(Theme theme) {
        return theme == null || LEGACY.equals(theme.name) ? DEFAULT : theme.name;
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    @Column(length = 50, unique = true, nullable = false)
    public String name;

    @Column(length = 500, nullable = false)
    public String description;

    @Column(length = 128, nullable = false)
    public String sheet;
}
