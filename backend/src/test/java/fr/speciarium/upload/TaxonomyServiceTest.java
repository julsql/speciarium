package fr.speciarium.upload;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.net.http.HttpTimeoutException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

class TaxonomyServiceTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    /** API simulée : réponses JSON par nom / id, compteur d'appels. */
    static class FakeApi implements TaxonomyApi {
        final Map<String, String> search = new ConcurrentHashMap<>();
        final Map<Long, String> taxa = new ConcurrentHashMap<>();
        final Map<String, String> gbif = new ConcurrentHashMap<>();
        final AtomicInteger calls = new AtomicInteger();
        volatile String lastKingdomHint;
        volatile Exception failure;

        @Override
        public JsonNode inaturalistSearch(String query) throws Exception {
            calls.incrementAndGet();
            if (failure != null) throw failure;
            return JSON.readTree(search.getOrDefault(query, "{\"results\":[]}"));
        }

        @Override
        public JsonNode inaturalistTaxon(long id) throws Exception {
            calls.incrementAndGet();
            if (failure != null) throw failure;
            return JSON.readTree(taxa.getOrDefault(id, "{\"results\":[]}"));
        }

        @Override
        public JsonNode gbifMatch(String name, String kingdomHint) throws Exception {
            calls.incrementAndGet();
            lastKingdomHint = kingdomHint;
            if (failure != null) throw failure;
            return JSON.readTree(gbif.getOrDefault(name, "{\"matchType\":\"NONE\"}"));
        }
    }

    private static final String CHLORIS_SEARCH = """
        {"results":[
          {"id":1,"name":"Chloris","rank":"genus","iconic_taxon_name":"Aves","preferred_common_name":"Verdiers"},
          {"id":2,"name":"Chloris chloris","matched_term":"Chloris chloris","rank":"species",
           "iconic_taxon_name":"Aves","preferred_common_name":"Verdier d'Europe"}
        ]}""";

    @Test
    void correspondance_exacte_inaturalist_et_lignee_complete() {
        FakeApi api = new FakeApi();
        api.search.put("Chloris chloris", CHLORIS_SEARCH);
        api.taxa.put(2L, """
            {"results":[{"id":2,"rank":"species","name":"Chloris chloris","ancestors":[
              {"rank":"kingdom","name":"Animalia"},{"rank":"phylum","name":"Chordata"},
              {"rank":"class","name":"Aves"},
              {"rank":"order","name":"Passeriformes"},{"rank":"family","name":"Fringillidae"}]}]}""");
        TaxonomyService service = new TaxonomyService(api);

        var t = service.lookup("Chloris chloris");
        assertEquals("Chordata", t.phylum(), "embranchement lu dans la lignée iNaturalist");
        assertEquals("Verdier d'Europe", t.frenchName(), "le genre « Chloris » sorti en premier est ignoré");
        assertEquals("Animalia", t.kingdom());
        assertEquals("Aves", t.classField());
        assertEquals("Passeriformes", t.orderField());
        assertEquals("Fringillidae", t.family());
        assertEquals("Chloris", t.genus());
        assertEquals("chloris", t.species());
        assertEquals(2, api.calls.get(), "lignée complète : pas d'appel GBIF");
    }

    @Test
    void gbif_comble_les_trous_avec_indice_de_regne() {
        FakeApi api = new FakeApi();
        api.search.put("Chloris chloris", CHLORIS_SEARCH);
        api.taxa.put(2L, """
            {"results":[{"id":2,"rank":"species","name":"Chloris chloris","ancestors":[
              {"rank":"kingdom","name":"Animalia"},{"rank":"class","name":"Aves"}]}]}""");
        // homonymie : la graminée a la meilleure confiance mais le règne attendu tranche
        api.gbif.put("Chloris chloris", """
            {"matchType":"NONE","canonicalName":"Chloris chloris","alternatives":[
              {"matchType":"EXACT","confidence":99,"usageKey":10,"kingdom":"Plantae","class":"Liliopsida",
               "order":"Poales","family":"Poaceae"},
              {"matchType":"EXACT","confidence":97,"usageKey":20,"kingdom":"Animalia","class":"Aves",
               "order":"Passeriformes","family":"Fringillidae"}]}""");
        TaxonomyService service = new TaxonomyService(api);

        var t = service.lookup("Chloris chloris");
        assertEquals("Animalia", api.lastKingdomHint);
        assertEquals("Aves", t.classField());
        assertEquals("Passeriformes", t.orderField());
        assertEquals("Fringillidae", t.family());
    }

    @Test
    void sans_taxon_inaturalist_gbif_seul_et_nom_francais_vide() {
        FakeApi api = new FakeApi();
        api.gbif.put("Bufo", """
            {"matchType":"EXACT","confidence":95,"usageKey":1,"kingdom":"Animalia","phylum":"Chordata","class":"Amphibia",
             "order":"Anura","family":"Bufonidae"}""");
        TaxonomyService service = new TaxonomyService(api);

        var t = service.lookup("Bufo x");
        assertNull(api.lastKingdomHint);
        assertEquals("Chordata", t.phylum(), "embranchement repris de GBIF");
        assertEquals("Bufonidae", t.family());
        assertEquals("", t.frenchName());
        assertEquals("x", t.species());
    }

    @Test
    void cache_des_noms_resolus() {
        FakeApi api = new FakeApi();
        TaxonomyService service = new TaxonomyService(api);
        service.lookup("Vulpes vulpes");
        int calls = api.calls.get();
        service.lookup("Vulpes vulpes");
        assertEquals(calls, api.calls.get());
        assertTrue(service.isCached("Vulpes vulpes"));
    }

    @Test
    void timeout_donne_une_taxonomie_vide_non_mise_en_cache() {
        FakeApi api = new FakeApi();
        api.failure = new HttpTimeoutException("request timed out");
        TaxonomyService service = new TaxonomyService(api);

        var t = service.lookup("Lynx lynx");
        assertEquals(TaxonomyService.empty("Lynx lynx"), t);
        assertFalse(service.isCached("Lynx lynx"), "réessayé au prochain upload");
    }

    @Test
    void resolution_parallele_des_noms_distincts() {
        FakeApi api = new FakeApi();
        TaxonomyService service = new TaxonomyService(api);
        var result = service.resolveAll(List.of("Vulpes vulpes", "Lynx lynx", "Vulpes vulpes"));
        assertEquals(2, result.size());
        assertEquals("Lynx", result.get("Lynx lynx").genus());
        // 2 noms × (recherche iNat + GBIF), pas de doublon
        assertEquals(4, api.calls.get());
    }
}
