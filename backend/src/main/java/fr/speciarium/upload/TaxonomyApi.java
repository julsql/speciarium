package fr.speciarium.upload;

import com.fasterxml.jackson.databind.JsonNode;

/** Appels HTTP de la résolution taxonomique, isolés pour être remplacés en test. */
public interface TaxonomyApi {

    /** `GET api.inaturalist.org/v1/taxa?q=…&locale=fr` (réponse complète). */
    JsonNode inaturalistSearch(String query) throws Exception;

    /** `GET api.inaturalist.org/v1/taxa/{id}?locale=fr` (réponse complète). */
    JsonNode inaturalistTaxon(long taxonId) throws Exception;

    /** `GET api.gbif.org/v1/species/match?name=…&kingdom=…&verbose=true`. */
    JsonNode gbifMatch(String name, String kingdomHint) throws Exception;
}
