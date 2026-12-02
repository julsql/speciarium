package fr.speciarium.websocket;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.websocket.OnClose;
import jakarta.websocket.OnOpen;
import jakarta.websocket.Session;
import jakarta.websocket.server.PathParam;
import jakarta.websocket.server.ServerEndpoint;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Progression d'un upload, cloisonnée par `uploadId` (UUID aléatoire généré
 * par le client) : chaque navigateur ne reçoit que la progression de son envoi.
 */
@ServerEndpoint("/ws/progress/{uploadId}")
@ApplicationScoped
public class ProgressSocket {

    private final Map<String, Set<Session>> byUpload = new ConcurrentHashMap<>();

    @OnOpen
    public void onOpen(Session s, @PathParam("uploadId") String uploadId) {
        byUpload.computeIfAbsent(uploadId, k -> ConcurrentHashMap.newKeySet()).add(s);
    }

    @OnClose
    public void onClose(Session s, @PathParam("uploadId") String uploadId) {
        byUpload.computeIfPresent(uploadId, (k, set) -> {
            set.remove(s);
            return set.isEmpty() ? null : set;
        });
    }

    public void send(UUID uploadId, String message) {
        sendRaw(uploadId, "{\"progress\":" + quote(message) + "}");
    }

    public void sendNumber(UUID uploadId, int n) {
        sendRaw(uploadId, "{\"progress\":" + n + "}");
    }

    int listeners(UUID uploadId) {
        Set<Session> set = byUpload.get(uploadId.toString());
        return set == null ? 0 : set.size();
    }

    private void sendRaw(UUID uploadId, String payload) {
        Set<Session> sessions = byUpload.get(uploadId.toString());
        if (sessions == null) return;
        for (Session s : sessions) {
            if (s.isOpen()) {
                try { s.getBasicRemote().sendText(payload); } catch (IOException ignored) { /* client parti */ }
            }
        }
    }

    static String quote(String s) {
        StringBuilder sb = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            switch (c) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> {
                    if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
                    else sb.append(c);
                }
            }
        }
        return sb.append('"').toString();
    }
}
