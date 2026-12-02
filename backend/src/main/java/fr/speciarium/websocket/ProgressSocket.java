package fr.speciarium.websocket;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import fr.speciarium.upload.UploadStatus;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.websocket.OnClose;
import jakarta.websocket.OnError;
import jakarta.websocket.OnOpen;
import jakarta.websocket.Session;
import jakarta.websocket.server.PathParam;
import jakarta.websocket.server.ServerEndpoint;
import org.jboss.logging.Logger;

import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Progression d'un upload, cloisonnée par `uploadId` (UUID aléatoire généré
 * par le client) : messages `{"type":"status", ...UploadStatus}`.
 * Un envoi qui échoue n'interrompt jamais le traitement.
 */
@ServerEndpoint("/ws/progress/{uploadId}")
@ApplicationScoped
public class ProgressSocket {

    private static final Logger LOG = Logger.getLogger(ProgressSocket.class);
    private static final ObjectMapper JSON = new ObjectMapper();

    private final Map<String, Set<Session>> byUpload = new ConcurrentHashMap<>();

    @OnOpen
    public void onOpen(Session s, @PathParam("uploadId") String uploadId) {
        byUpload.computeIfAbsent(uploadId, k -> ConcurrentHashMap.newKeySet()).add(s);
    }

    @OnClose
    public void onClose(Session s, @PathParam("uploadId") String uploadId) {
        remove(s, uploadId);
    }

    @OnError
    public void onError(Session s, @PathParam("uploadId") String uploadId, Throwable error) {
        remove(s, uploadId);
    }

    public void sendStatus(UploadStatus status) {
        sendRaw(status.uploadId(), toMessage(status));
    }

    public static String toMessage(UploadStatus status) {
        ObjectNode node = JSON.createObjectNode().put("type", "status");
        node.setAll((ObjectNode) JSON.valueToTree(status));
        return node.toString();
    }

    int listeners(UUID uploadId) {
        Set<Session> set = byUpload.get(uploadId.toString());
        return set == null ? 0 : set.size();
    }

    private void remove(Session s, String uploadId) {
        byUpload.computeIfPresent(uploadId, (k, set) -> {
            set.remove(s);
            return set.isEmpty() ? null : set;
        });
    }

    private void sendRaw(UUID uploadId, String payload) {
        Set<Session> sessions = byUpload.get(uploadId.toString());
        if (sessions == null) return;
        for (Session s : sessions) {
            try {
                // envoi bloquant sérialisé par session : les workers poussent en parallèle
                synchronized (s) {
                    if (s.isOpen()) s.getBasicRemote().sendText(payload);
                }
            } catch (Exception e) {
                // client parti : la progression est relue via /status
                LOG.debugf("Envoi WebSocket impossible (%s) : %s", uploadId, e.getMessage());
            }
        }
    }
}
