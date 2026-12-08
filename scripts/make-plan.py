# Writes data/plan.json for the three-bedroom house. Run: python3 scripts/make-plan.py
# Geometry is written down here as numbers; derive() does all the arithmetic. The `expect` values are the
# figures printed on the drawing; they are filled from a first derive run and then frozen (see PROGRESS.md).
import json, sys

E, I = 0.2, 0.1  # exterior / interior wall thickness
nodes = {
    'n1': [0.0, 0.0], 'n2': [3.8, 0.0], 'n3': [7.4, 0.0], 'n4': [9.2, 0.0], 'n5': [11.8, 0.0], 'n6': [14.4, 0.0],
    'n7': [14.4, 3.8], 'n8': [14.4, 10.4], 'n9': [9.2, 10.4], 'n10': [0.0, 10.4], 'n11': [0.0, 3.8],
    'n12': [3.8, 3.8], 'n13': [7.4, 3.8], 'n14': [9.2, 3.8], 'n15': [11.8, 3.8], 'n16': [7.4, 5.2], 'n17': [9.2, 5.2],
}
def w(id, a, b, kind):
    return {'id': id, 'a': a, 'b': b, 'thickness': E if kind == 'exterior' else I, 'kind': kind}
walls = [
    w('ext_s_bed2', 'n1', 'n2', 'exterior'), w('ext_s_bed3', 'n2', 'n3', 'exterior'), w('ext_s_hall', 'n3', 'n4', 'exterior'),
    w('ext_s_bath', 'n4', 'n5', 'exterior'), w('ext_s_ensuite', 'n5', 'n6', 'exterior'),
    w('ext_e_ensuite', 'n6', 'n7', 'exterior'), w('ext_e_master', 'n7', 'n8', 'exterior'),
    w('ext_n_master', 'n8', 'n9', 'exterior'), w('ext_n_living', 'n9', 'n10', 'exterior'),
    w('ext_w_living', 'n10', 'n11', 'exterior'), w('ext_w_bed2', 'n11', 'n1', 'exterior'),
    w('int_bed2_living', 'n11', 'n12', 'interior'), w('int_bed3_living', 'n12', 'n13', 'interior'),
    w('int_bed2_bed3', 'n2', 'n12', 'interior'), w('int_bed3_hall', 'n3', 'n13', 'interior'),
    w('int_hall_living_w', 'n13', 'n16', 'interior'), w('int_hall_living_n', 'n16', 'n17', 'interior'),
    w('int_hall_bath', 'n4', 'n14', 'interior'), w('int_hall_master', 'n14', 'n17', 'interior'),
    w('int_living_master', 'n17', 'n9', 'interior'), w('int_bath_master', 'n14', 'n15', 'interior'),
    w('int_ensuite_master', 'n15', 'n7', 'interior'), w('int_bath_ensuite', 'n5', 'n15', 'interior'),
]
DH = 2.3  # door head (3.0 m ceilings)
def door(id, wall, off, width, hinge, into, **k):
    return {'id': id, 'type': 'door', 'wall': wall, 'offset': off, 'width': width, 'sill': 0.0, 'head': DH, 'hinge': hinge, 'swingInto': into, **k}
def win(id, wall, off, width, sill, head):
    return {'id': id, 'type': 'window', 'wall': wall, 'offset': off, 'width': width, 'sill': sill, 'head': head}
openings = [
    door('door_front', 'ext_s_hall', 0.9, 1.0, 'b', 'hall', entrance=True),
    {'id': 'open_hall_living', 'type': 'opening', 'wall': 'int_hall_living_n', 'offset': 0.9, 'width': 1.4, 'sill': 0.0, 'head': 2.6},
    door('door_bed2', 'int_bed2_living', 3.0, 0.9, 'b', 'bed2'),
    door('door_bed3', 'int_bed3_hall', 3.0, 0.9, 'b', 'bed3'),
    door('door_bath', 'int_hall_bath', 2.6, 0.8, 'b', 'bath'),
    door('door_master', 'int_hall_master', 0.7, 0.9, 'a', 'master'),
    door('door_ensuite', 'int_ensuite_master', 0.8, 0.8, 'a', 'ensuite'),
    # glazing: floor-to-ceiling to the garden, sills elsewhere
    win('win_living_west', 'ext_w_living', 3.3, 5.4, 0.0, 2.75),
    win('win_living_north', 'ext_n_living', 5.2, 3.6, 0.0, 2.75),
    win('win_kitchen', 'ext_n_living', 1.6, 2.0, 1.05, 2.6),
    win('win_master_north', 'ext_n_master', 2.6, 3.2, 0.0, 2.75),
    win('win_master_east', 'ext_e_master', 4.2, 1.6, 0.6, 2.6),
    win('win_bed2_west', 'ext_w_bed2', 1.9, 1.8, 0.8, 2.6),
    win('win_bed2_south', 'ext_s_bed2', 1.9, 1.6, 0.8, 2.6),
    win('win_bed3_south', 'ext_s_bed3', 1.8, 2.0, 0.9, 2.6),
    win('win_bath', 'ext_s_bath', 1.3, 1.2, 1.5, 2.4),
    win('win_ensuite', 'ext_e_ensuite', 1.9, 1.0, 1.5, 2.4),
]
def room(id, name, label, loop, floor):
    return {'id': id, 'name': name, 'label': label, 'loop': loop, 'floor': floor, 'expect': {'clear': [0, 0], 'netArea': 1, 'source': 'printed'}}
rooms = [
    room('living', 'Living / Dining / Kitchen', 'LIVING · DINING · KITCHEN', ['n11', 'n12', 'n13', 'n16', 'n17', 'n9', 'n10'], 'oak'),
    room('hall', 'Entrance hall', 'HALL', ['n3', 'n4', 'n14', 'n17', 'n16', 'n13'], 'oak'),
    room('bed2', 'Bedroom 2', 'BEDROOM 2', ['n1', 'n2', 'n12', 'n11'], 'oak'),
    room('bed3', 'Bedroom 3', 'BEDROOM 3', ['n2', 'n3', 'n13', 'n12'], 'oak'),
    room('bath', 'Bathroom', 'BATH', ['n4', 'n5', 'n15', 'n14'], 'tile'),
    room('ensuite', 'En-suite', 'EN-SUITE', ['n5', 'n6', 'n7', 'n15'], 'tile'),
    room('master', 'Main bedroom', 'MAIN BEDROOM', ['n14', 'n15', 'n7', 'n8', 'n9', 'n17'], 'oak'),
]
def f(id, type, rm, size, at, rot, **k):
    return {'id': id, 'type': type, 'room': rm, 'size': size, 'at': at, 'rotation': rot, **k}
furniture = [
    # kitchen along the north wall, island, fridge on the east wall
    f('kitchen_counter', 'counter', 'living', [3.2, 0.65, 0.92], [7.49, 9.965], 0),
    f('fridge', 'fridge', 'living', [0.7, 0.7, 2.1], [8.79, 8.7], 270),
    f('island', 'island', 'living', [2.4, 0.95, 0.92], [7.0, 8.3], 0),
    # dining between the lounge and the kitchen
    f('dining_table', 'table', 'living', [2.0, 1.0, 0.75], [6.1, 6.0], 90),
    f('chair_1', 'chair', 'living', [0.45, 0.5, 0.85], [5.33, 5.4], 90),
    f('chair_2', 'chair', 'living', [0.45, 0.5, 0.85], [5.33, 6.0], 90),
    f('chair_3', 'chair', 'living', [0.45, 0.5, 0.85], [5.33, 6.6], 90),
    f('chair_4', 'chair', 'living', [0.45, 0.5, 0.85], [6.87, 5.4], 270),
    f('chair_5', 'chair', 'living', [0.45, 0.5, 0.85], [6.87, 6.0], 270),
    f('chair_6', 'chair', 'living', [0.45, 0.5, 0.85], [6.87, 6.6], 270),
    # lounge facing the west garden glazing
    f('sofa', 'sofa', 'living', [2.6, 0.95, 0.82], [3.7, 6.2], 270),
    f('coffee_table', 'coffee_table', 'living', [1.2, 0.7, 0.4], [2.4, 6.2], 90),
    f('armchair', 'armchair', 'living', [0.8, 0.8, 0.82], [2.6, 8.15], 0),
    f('floor_lamp', 'floor_lamp', 'living', [0.4, 0.4, 1.6], [3.7, 7.75], 0),
    f('bookcase', 'bookcase', 'living', [1.8, 0.38, 2.0], [5.9, 4.05], 180),
    f('plant', 'plant', 'living', [0.5, 0.5, 1.3], [0.4, 4.13], 0),
    f('plant_2', 'plant', 'living', [0.5, 0.5, 1.3], [1.6, 10.03], 0),
    f('rug_living', 'rug', 'living', [3.0, 2.2, 0.01], [2.4, 6.2], 90, flat=True),
    # hall
    f('console', 'console', 'hall', [1.0, 0.35, 0.8], [7.64, 1.85], 90),
    # main bedroom: bed head on the west wall facing the east window, wardrobe on the east wall
    f('bed', 'bed', 'master', [1.8, 2.1, 1.05], [10.31, 7.7], 90),
    f('bedside_s', 'bedside', 'master', [0.45, 0.42, 0.5], [9.47, 6.5], 90),
    f('bedside_n', 'bedside', 'master', [0.45, 0.42, 0.5], [9.47, 8.9], 90),
    f('wardrobe', 'wardrobe', 'master', [2.4, 0.65, 2.3], [13.965, 5.15], 270),
    f('dresser', 'dresser', 'master', [1.4, 0.5, 0.8], [11.1, 4.11], 180),
    f('armchair_master', 'armchair', 'master', [0.8, 0.8, 0.82], [13.85, 9.85], 0),
    f('rug_master', 'rug', 'master', [2.6, 2.0, 0.01], [10.7, 7.7], 90, flat=True),
    # bedroom 2: double bed head on the east wall
    f('bed_2', 'bed', 'bed2', [1.6, 2.0, 1.0], [2.73, 1.58], 270),
    f('wardrobe_2', 'wardrobe', 'bed2', [1.8, 0.58, 2.3], [1.15, 3.45], 180),
    # bedroom 3: single bed, desk under the window
    f('bed_3', 'bed', 'bed3', [1.0, 2.0, 0.9], [4.46, 2.74], 0),
    f('desk', 'desk', 'bed3', [1.3, 0.6, 0.75], [5.9, 0.41], 180),
    f('desk_chair', 'desk_chair', 'bed3', [0.45, 0.5, 0.85], [5.9, 1.0], 0),
    f('wardrobe_3', 'wardrobe', 'bed3', [1.4, 0.6, 2.3], [7.04, 1.15], 270),
    # family bathroom
    f('bathtub', 'bathtub', 'bath', [1.7, 0.75, 0.55], [10.6, 0.485], 180),
    f('vanity', 'vanity', 'bath', [1.0, 0.5, 0.85], [11.49, 2.3], 270),
    f('toilet', 'toilet', 'bath', [0.38, 0.65, 0.78], [11.42, 3.35], 270),
    # en-suite
    f('shower', 'shower', 'ensuite', [1.2, 0.95, 2.1], [13.69, 0.585], 180),
    f('vanity_ensuite', 'vanity', 'ensuite', [1.0, 0.5, 0.85], [14.04, 3.2], 270),
    f('toilet_ensuite', 'toilet', 'ensuite', [0.38, 0.65, 0.78], [12.19, 1.1], 90),
]
chains = [
    {'axis': 'x', 'at': 1.9, 'items': ['wall:ext_w_bed2', 'room:bed2', 'wall:int_bed2_bed3', 'room:bed3', 'wall:int_bed3_hall', 'room:hall', 'wall:int_hall_bath', 'room:bath', 'wall:int_bath_ensuite', 'room:ensuite', 'wall:ext_e_ensuite']},
    {'axis': 'x', 'at': 8.0, 'items': ['wall:ext_w_living', 'room:living', 'wall:int_living_master', 'room:master', 'wall:ext_e_master']},
    {'axis': 'y', 'at': 1.9, 'items': ['wall:ext_s_bed2', 'room:bed2', 'wall:int_bed2_living', 'room:living', 'wall:ext_n_living']},
    {'axis': 'y', 'at': 5.6, 'items': ['wall:ext_s_bed3', 'room:bed3', 'wall:int_bed3_living', 'room:living', 'wall:ext_n_living']},
    {'axis': 'y', 'at': 13.0, 'items': ['wall:ext_s_ensuite', 'room:ensuite', 'wall:int_ensuite_master', 'room:master', 'wall:ext_n_master']},
]
plan = {
    'meta': {
        'name': 'Linden House',
        'description': 'Three-bedroom, two-bath single-storey garden house. Designed for this project (no supplied plan in input/), so every dimension below is the designer\'s own and is the number printed on the drawing.',
        'units': 'm',
        'axes': 'x east, y north, origin at the south-west corner on the wall centre-lines. three.js world = (x, 0, -y).',
        'source': 'designed', 'wallHeight': 3.0, 'cutHeight': 1.2, 'eyeHeight': 1.6,
    },
    'nodes': nodes, 'walls': walls, 'openings': openings, 'rooms': rooms,
    'overall': {'outside': [14.6, 10.6], 'source': 'printed'},
    'dimensionChains': chains, 'furniture': furniture,
}
if len(sys.argv) > 1:  # printed figures from a first derive run: {room: [cw, ch, area]}
    exp = json.load(open(sys.argv[1]))
    for r in rooms:
        cw, ch, a = exp[r['id']]
        r['expect'] = {'clear': [round(cw, 2), round(ch, 2)], 'netArea': round(a, 2), 'source': 'printed'}
else:  # keep the printed figures already in the plan: they are not recomputed from the geometry
    old = {r['id']: r['expect'] for r in json.load(open('data/plan.json'))['rooms']}
    for r in rooms:
        if r['id'] not in old: sys.exit(f"room {r['id']} has no printed size yet: pass a derive() export")
        r['expect'] = old[r['id']]
json.dump(plan, open('data/plan.json', 'w'), indent=2, ensure_ascii=False)
