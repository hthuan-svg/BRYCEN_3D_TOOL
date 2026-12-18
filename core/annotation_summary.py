"""Read-only counts of actual annotation objects, independent of work ledgers."""
from collections import Counter

VEHICLES = set('Car Truck Trailer Bus Carrier_truck Other_vehicle Construction_vehicle School_bus Special_vehicle Traffic_management_car Traffic_management_truck Police_Car Ambulance Fire_Engine Other_Emergency'.split())
TWO_THREE = set('Motorcyclist Cyclist Rider Motorcycle Motorcycle_riderless Bicycle_riderless Rider_undirected Kickboard Kickboard_riderless Motortricycle Police_Motorcycle Motorcycle_emergency'.split())
PEOPLE = {'Pedestrian', 'Pedestrian_undirected', 'Police'}
OCC = set('Pole Animal Other_class Traffic_cone Cushion_drum Cart Stroller Other_luggage Other_micromobility Vehicle_circumscribing Bar Other_dynamic_regulation'.split())


def group_name(name):
    if name in VEHICLES:
        return 'Vehicle (Winker)'
    if name in TWO_THREE:
        return 'Two/Three-wheel'
    if name in PEOPLE:
        return 'Pedestrian'
    if name.startswith('Sign_'):
        return 'Sign'
    if name == 'Traffic_light':
        return 'Light'
    if name in OCC:
        return 'OCC'
    return 'Other'


def annotation_summary(scene, ontology):
    names = dict.fromkeys(c['name'] for c in ontology.get('classes', []) if c.get('name'))
    totals = Counter()
    frames = {}
    for frame, entry in scene.get('frames', {}).items():
        counts = Counter(obj['class'] for obj in entry.get('objects', []))
        frames[str(frame)] = dict(counts)
        totals.update(counts)
        for name in counts:
            names.setdefault(name, None)
    return {'scene_id': scene['id'], 'classes': [
        {'name': name, 'group': group_name(name), 'count': totals[name]} for name in names
    ], 'frame_classes': frames, 'total': sum(totals.values())}
