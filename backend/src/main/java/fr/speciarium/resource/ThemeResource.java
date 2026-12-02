package fr.speciarium.resource;

import fr.speciarium.model.AppUser;
import fr.speciarium.model.MapTiles;
import fr.speciarium.model.Theme;
import fr.speciarium.security.CurrentUser;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.util.List;

@Path("/api")
@Produces(MediaType.APPLICATION_JSON)
public class ThemeResource {

    @Inject CurrentUser current;

    public record ThemeDto(Long id, String name, String description, String sheet, boolean active) {}
    public record MapTilesDto(Long id, String name, String description, String server, boolean active) {}

    @GET
    @Path("/themes")
    public List<ThemeDto> themes() {
        AppUser user = current.require();
        String currentName = Theme.effectiveName(user.theme);
        return Theme.<Theme>list("name <> ?1 order by id", Theme.LEGACY).stream()
            .map(t -> new ThemeDto(t.id, t.name, t.description, t.sheet, t.name.equals(currentName)))
            .toList();
    }

    @POST
    @Path("/themes/{id}/select")
    @Transactional
    public Response selectTheme(@PathParam("id") Long id) {
        AppUser user = current.requireManaged();
        Theme t = Theme.findById(id);
        if (t == null || Theme.LEGACY.equals(t.name)) throw new NotFoundException();
        user.theme = t;
        return Response.noContent().build();
    }

    @GET
    @Path("/map-tiles")
    public List<MapTilesDto> mapTiles() {
        AppUser user = current.require();
        Long currentId = user.mapTiles != null ? user.mapTiles.id : null;
        return MapTiles.<MapTiles>listAll().stream()
            .map(m -> new MapTilesDto(m.id, m.name, m.description, m.server, m.id.equals(currentId)))
            .toList();
    }

    @POST
    @Path("/map-tiles/{id}/select")
    @Transactional
    public Response selectMapTiles(@PathParam("id") Long id) {
        AppUser user = current.requireManaged();
        MapTiles m = MapTiles.findById(id);
        if (m == null) throw new NotFoundException();
        user.mapTiles = m;
        return Response.noContent().build();
    }
}
