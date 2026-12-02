package fr.speciarium.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import fr.speciarium.upload.TaxonomyApi;
import io.quarkus.test.Mock;
import jakarta.enterprise.context.ApplicationScoped;

/** Aucun appel réseau en test : réponses vides, ou panne simulée via {@link #failWith}. */
@Mock
@ApplicationScoped
public class StubTaxonomyApi implements TaxonomyApi {

    private static final JsonNode EMPTY = new ObjectMapper().createObjectNode().putArray("results");

    /** Exception levée par tous les appels (null = réponses vides). */
    public static volatile Exception failWith;

    @Override
    public JsonNode inaturalistSearch(String query) throws Exception {
        if (failWith != null) throw failWith;
        return new ObjectMapper().createObjectNode().set("results", EMPTY);
    }

    @Override
    public JsonNode inaturalistTaxon(long taxonId) throws Exception {
        if (failWith != null) throw failWith;
        return new ObjectMapper().createObjectNode().set("results", EMPTY);
    }

    @Override
    public JsonNode gbifMatch(String name, String kingdomHint) throws Exception {
        if (failWith != null) throw failWith;
        return new ObjectMapper().readTree("{\"matchType\":\"NONE\"}");
    }
}
