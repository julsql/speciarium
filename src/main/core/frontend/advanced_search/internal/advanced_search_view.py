from main.core.frontend.advanced_search.internal.forms import SpeciesSearchForm


def advanced_search(request):
    user = request.user
    collections = user.collections.all()
    current_collection = user.current_collection
    fallback_collection = current_collection or collections.first()
    current_collection_id = fallback_collection.id if fallback_collection else None
    form = SpeciesSearchForm(request.GET or None, current_collection_id, user=user)
    continents = form.continents
    years = form.years
    countries = form.countries
    regions = form.regions
    kingdoms = form.kingdoms
    classes = form.classes
    orders = form.orders
    group_bys = form.group_bys
    compare_collection_choices = form.compare_collection_choices
    return (form, continents, years, countries, regions, kingdoms, classes,
            orders, group_bys, compare_collection_choices)
