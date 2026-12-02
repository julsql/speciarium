package fr.speciarium.websocket;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ProgressSocketTest {

    @Test
    void echappement_json() {
        assertEquals("\"Erreur sur \\\"a\\\\b\\\"\\n\"", ProgressSocket.quote("Erreur sur \"a\\b\"\n"));
        assertEquals("\"\\u0001\"", ProgressSocket.quote("\u0001"));
    }
}
