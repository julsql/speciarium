package fr.speciarium.websocket;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import fr.speciarium.upload.UploadStatus;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ProgressSocketTest {

    @Test
    void message_status_serialise_en_json() throws Exception {
        UUID id = UUID.randomUUID();
        var status = new UploadStatus(id, 3L, "running", 10, 4, 2, 1, 0, 1,
            List.of(new UploadStatus.ImageError("France/\"a\\b\".jpg", "Image illisible\n")));
        JsonNode node = new ObjectMapper().readTree(ProgressSocket.toMessage(status));
        assertEquals("status", node.get("type").asText());
        assertEquals(id.toString(), node.get("uploadId").asText());
        assertEquals(10, node.get("total").asInt());
        assertEquals("France/\"a\\b\".jpg", node.get("errors").get(0).get("path").asText());
        assertEquals("Image illisible\n", node.get("errors").get(0).get("message").asText());
    }
}
