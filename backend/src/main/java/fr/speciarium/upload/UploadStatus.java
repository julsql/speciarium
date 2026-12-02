package fr.speciarium.upload;

import java.util.List;
import java.util.UUID;

/** État d'un upload asynchrone, tel que décrit dans docs/upload-contract.md. */
public record UploadStatus(
    UUID uploadId,
    Long collectionId,
    String status,
    int total,
    int processed,
    int added,
    int changed,
    int deleted,
    int failed,
    List<ImageError> errors
) {
    public record ImageError(String path, String message) {}
}
