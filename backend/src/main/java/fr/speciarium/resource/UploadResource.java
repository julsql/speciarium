package fr.speciarium.resource;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.ObjectMapper;
import fr.speciarium.common.ApiError;
import fr.speciarium.model.AppUser;
import fr.speciarium.model.Collection;
import fr.speciarium.model.UploadAction;
import fr.speciarium.security.CurrentUser;
import fr.speciarium.service.CollectionService;
import fr.speciarium.upload.ImageResizer;
import fr.speciarium.upload.PhotoMetadataExtractor;
import fr.speciarium.upload.UnsafePathException;
import fr.speciarium.upload.UploadQueue;
import fr.speciarium.upload.UploadService;
import fr.speciarium.upload.UploadStatus;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.jboss.logging.Logger;
import org.jboss.resteasy.reactive.RestForm;
import org.jboss.resteasy.reactive.multipart.FileUpload;

import java.io.IOException;
import java.util.*;

/**
 * Upload v2 (docs/upload-contract.md) : lots mis en file (202), finalisation
 * (suppressions après traitement), annulation avec rollback complet, statut.
 */
@Path("/api/upload-images")
@Produces(MediaType.APPLICATION_JSON)
public class UploadResource {

    private static final Logger LOG = Logger.getLogger(UploadResource.class);
    private static final ObjectMapper JSON = new ObjectMapper();

    @Inject CurrentUser current;
    @Inject CollectionService collections;
    @Inject UploadService uploadService;
    @Inject UploadQueue queue;
    @Inject ImageResizer resizer;
    @Inject PhotoMetadataExtractor metadata;

    public record FinalizeBody(
        @JsonProperty("upload_id") String uploadId,
        @JsonProperty("imageToDelete") List<String> imageToDelete
    ) {}

    public record CancelBody(@JsonProperty("upload_id") String uploadId) {}

    @POST
    @Path("/{collectionId}")
    @Consumes(MediaType.MULTIPART_FORM_DATA)
    public Response upload(
        @PathParam("collectionId") Long collectionId,
        @RestForm("upload_id") String uploadIdStr,
        @RestForm("metadata") String metadataJson,
        @RestForm("images") List<FileUpload> images
    ) {
        requireUploadWorker();
        AppUser user = current.require();
        CollectionService.denyDemo(user);
        UUID uploadId = parseUploadId(uploadIdStr);
        Collection collection = collections.requireOwned(user, collectionId);

        List<UploadService.ImageMeta> metas = parseMetadata(metadataJson);
        List<FileUpload> files = images == null ? List.of() : images;
        if (files.size() != metas.size()) {
            throw new ApiError(400, "metadata_mismatch",
                "Le nombre d'images (" + files.size() + ") ne correspond pas aux métadonnées (" + metas.size() + ").");
        }
        for (UploadService.ImageMeta meta : metas) {
            try {
                resizer.checkRelative(collection.id, meta.filepath());
            } catch (UnsafePathException e) {
                throw new ApiError(400, "invalid_path", e.getMessage());
            }
        }

        // hash manquant : calculé ici pour que la clé d'idempotence soit stable
        List<UploadService.ImageMeta> withHash = new ArrayList<>(metas.size());
        for (int i = 0; i < metas.size(); i++) {
            UploadService.ImageMeta m = metas.get(i);
            withHash.add(m.hash() != null && !m.hash().isBlank() ? m
                : new UploadService.ImageMeta(m.filepath(), metadata.sha256(files.get(i).uploadedFile().toFile()),
                    m.datetime(), m.latitude(), m.longitude()));
        }
        Set<String> existing = uploadService.existingKeys(collection.id, withHash.stream()
            .map(m -> ImageResizer.url(collection.id, "vignettes", m.filepath())).toList());

        // sous verrou : aucun lot ne peut être mis en file après une annulation/finalisation
        return queue.withLock(uploadId, () -> enqueue(user, collection, uploadId, files, withHash, existing));
    }

    private Response enqueue(AppUser user, Collection collection, UUID uploadId, List<FileUpload> files,
                             List<UploadService.ImageMeta> withHash, Set<String> existing) {
        String status = uploadService.ensureUploadAction(uploadId, user.id, collection.id);
        if (!UploadAction.STATUS_RUNNING.equals(status)) throw closed(status);

        int skipped = 0;
        List<UploadQueue.StagedItem> accepted = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < withHash.size(); i++) {
            UploadService.ImageMeta meta = withHash.get(i);
            String thumb = ImageResizer.url(collection.id, "vignettes", meta.filepath());
            String key = UploadQueue.stagingKey(meta.filepath(), meta.hash());
            if (existing.contains(thumb + "\n" + meta.hash()) || queue.isStaged(uploadId, key) || !seen.add(key)) {
                skipped++;
                continue;
            }
            try {
                accepted.add(queue.stage(uploadId, collection.id, files.get(i).uploadedFile(), meta));
            } catch (IOException e) {
                LOG.errorf(e, "Staging impossible pour %s", meta.filepath());
                throw new ApiError(500, "staging_failed", "Impossible d'enregistrer les images reçues.");
            }
        }
        uploadService.addTotal(uploadId, accepted.size());
        queue.submit(uploadId, collection.id, accepted);
        queue.pushStatus(uploadId);
        LOG.infof("Lot reçu (upload %s, collection %d) : %d en file, %d ignorée(s)",
            uploadId, collection.id, accepted.size(), skipped);

        return Response.accepted(Map.of("uploadId", uploadId, "accepted", accepted.size(), "skipped", skipped))
            .build();
    }

    @POST
    @Path("/{collectionId}/finalize")
    @Consumes(MediaType.APPLICATION_JSON)
    public Response finalizeUpload(@PathParam("collectionId") Long collectionId, FinalizeBody body) {
        requireUploadWorker();
        AppUser user = current.require();
        CollectionService.denyDemo(user);
        UUID uploadId = parseUploadId(body == null ? null : body.uploadId());
        Collection collection = collections.requireOwned(user, collectionId);

        queue.withLock(uploadId, () -> {
            String status = uploadService.ensureUploadAction(uploadId, user.id, collection.id);
            if (isCancel(status)) throw closed(status);
            if (UploadAction.STATUS_RUNNING.equals(status)) {
                List<String> toDelete = body.imageToDelete() == null ? List.of() : body.imageToDelete();
                try {
                    queue.writeFinalizeRequest(uploadId, toDelete);
                } catch (IOException e) {
                    LOG.errorf(e, "finalize.json non écrit pour %s", uploadId);
                    throw new ApiError(500, "staging_failed", "Impossible d'enregistrer la finalisation.");
                }
                uploadService.setStatus(uploadId, UploadAction.STATUS_FINALIZING);
            }
            return null;
        });
        queue.maybeFinalize(uploadId);
        // finalizing / done : finalisation déjà demandée (retry idempotent)
        queue.pushStatus(uploadId);
        return Response.accepted(uploadService.status(uploadId).orElseThrow()).build();
    }

    /**
     * Annule un upload avant sa finalisation : rollback complet (lignes, espèces créées,
     * fichiers écrasés restaurés), statut `cancelling` → `cancelled`. Idempotent.
     */
    @POST
    @Path("/{collectionId}/cancel")
    @Consumes(MediaType.APPLICATION_JSON)
    public Response cancelUpload(@PathParam("collectionId") Long collectionId, CancelBody body) {
        requireUploadWorker();
        AppUser user = current.require();
        CollectionService.denyDemo(user);
        UUID uploadId = parseUploadId(body == null ? null : body.uploadId());
        Collection collection = collections.requireOwned(user, collectionId);

        UploadQueue.CancelResult result = queue.withLock(uploadId, () -> {
            // inconnu (aucun lot reçu) : créé directement annulé, un lot en retard sera refusé
            uploadService.ensureUploadAction(uploadId, user.id, collection.id, UploadAction.STATUS_CANCELLED);
            return queue.requestCancel(uploadId);
        });
        switch (result) {
            case FINALIZING -> throw new ApiError(409, "upload_finalizing",
                "Trop tard pour annuler : l'import est en cours de finalisation.");
            case FINISHED -> throw new ApiError(409, "upload_finished",
                "Trop tard pour annuler : l'import est déjà terminé.");
            default -> { }
        }
        queue.pushStatus(uploadId);
        return Response.accepted(uploadService.status(uploadId).orElseThrow()).build();
    }

    private static boolean isCancel(String status) {
        return UploadAction.STATUS_CANCELLING.equals(status) || UploadAction.STATUS_CANCELLED.equals(status);
    }

    private static ApiError closed(String status) {
        return new ApiError(409, "upload_closed", isCancel(status)
            ? "Cet envoi a été annulé." : "Cet envoi est déjà finalisé.");
    }

    /**
     * Pendant un déploiement, une instance qui n'est pas (encore) leader de la file refuse
     * les écritures d'upload : 503 + Retry-After, le client réessaie et tombe sur le leader.
     */
    private void requireUploadWorker() {
        if (!queue.accepting()) {
            throw new WebApplicationException(Response.status(503)
                .header("Retry-After", "2")
                .type(MediaType.APPLICATION_JSON)
                .entity(Map.of("error", "upload_worker_unavailable"))
                .build());
        }
    }

    @GET
    @Path("/status/{uploadId}")
    public UploadStatus status(@PathParam("uploadId") String uploadIdStr) {
        AppUser user = current.require();
        UUID uploadId = parseUploadId(uploadIdStr);
        Long owner = uploadService.ownerOf(uploadId);
        if (owner == null) throw new ApiError(404, "upload_not_found", "Envoi introuvable.");
        if (!owner.equals(user.id)) {
            throw new ApiError(403, "not_upload_owner", "Cet envoi appartient à un autre utilisateur.");
        }
        return uploadService.status(uploadId).orElseThrow();
    }

    private static UUID parseUploadId(String value) {
        if (value == null || value.isBlank()) {
            throw new ApiError(400, "upload_id_required", "Identifiant d'envoi manquant.");
        }
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException e) {
            throw new ApiError(400, "upload_id_invalid", "Identifiant d'envoi invalide.");
        }
    }

    private static List<UploadService.ImageMeta> parseMetadata(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return List.of(JSON.readValue(json, UploadService.ImageMeta[].class));
        } catch (Exception e) {
            throw new ApiError(400, "metadata_invalid", "Métadonnées JSON invalides.");
        }
    }
}
