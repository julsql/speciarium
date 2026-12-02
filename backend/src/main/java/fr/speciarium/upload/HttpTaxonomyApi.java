package fr.speciarium.upload;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.enterprise.context.ApplicationScoped;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/** Implémentation réseau de {@link TaxonomyApi} : connexion 5 s, requête 10 s. */
@ApplicationScoped
public class HttpTaxonomyApi implements TaxonomyApi {

    static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(10);
    private static final String INATURALIST = "https://api.inaturalist.org/v1/taxa";
    private static final String GBIF_MATCH = "https://api.gbif.org/v1/species/match";

    private final HttpClient http = HttpClient.newBuilder()
        .connectTimeout(CONNECT_TIMEOUT)
        .followRedirects(HttpClient.Redirect.NORMAL)
        .build();
    private final ObjectMapper json = new ObjectMapper();

    @Override
    public JsonNode inaturalistSearch(String query) throws Exception {
        return get(INATURALIST + "?locale=fr&q=" + encode(query));
    }

    @Override
    public JsonNode inaturalistTaxon(long taxonId) throws Exception {
        return get(INATURALIST + "/" + taxonId + "?locale=fr");
    }

    @Override
    public JsonNode gbifMatch(String name, String kingdomHint) throws Exception {
        String url = GBIF_MATCH + "?verbose=true&name=" + encode(name);
        if (kingdomHint != null) url += "&kingdom=" + encode(kingdomHint);
        return get(url);
    }

    private JsonNode get(String url) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
            .timeout(REQUEST_TIMEOUT)
            .header("Accept", "application/json")
            .GET().build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new IOException("HTTP " + response.statusCode() + " sur " + url);
        }
        return json.readTree(response.body());
    }

    private static String encode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
