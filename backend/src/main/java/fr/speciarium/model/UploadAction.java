package fr.speciarium.model;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "main_uploadaction")
public class UploadAction extends PanacheEntityBase {

    @Id
    @Column(name = "upload_id")
    public UUID uploadId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    public AppUser user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "collection_id")
    public Collection collection;

    @Column(name = "created_at", nullable = false, updatable = false)
    public OffsetDateTime createdAt;

    @Column(name = "images_uploaded", nullable = false)
    public int imagesUploaded = 0;

    @Column(name = "images_deleted", nullable = false)
    public int imagesDeleted = 0;

    @Column(name = "images_changed", nullable = false)
    public int imagesChanged = 0;

    /** running | finalizing | done | failed | cancelling | cancelled (cf. docs/upload-contract.md). */
    @Column(length = 16, nullable = false)
    public String status = STATUS_DONE;

    /** Images acceptées en file. */
    @Column(nullable = false)
    public int total = 0;

    /** Images traitées (réussites + échecs). */
    @Column(nullable = false)
    public int processed = 0;

    @Column(nullable = false)
    public int failed = 0;

    /** Tableau JSON `[{path, message}]`. */
    @Column(columnDefinition = "text", nullable = false)
    public String errors = "[]";

    public static final String STATUS_RUNNING = "running";
    public static final String STATUS_FINALIZING = "finalizing";
    public static final String STATUS_DONE = "done";
    public static final String STATUS_FAILED = "failed";
    /** Annulation demandée : rollback en cours (repris au démarrage). */
    public static final String STATUS_CANCELLING = "cancelling";
    /** Rollback terminé : la collection est dans son état d'avant l'import. */
    public static final String STATUS_CANCELLED = "cancelled";

    @PrePersist
    void prePersist() {
        if (createdAt == null) createdAt = OffsetDateTime.now();
    }
}
