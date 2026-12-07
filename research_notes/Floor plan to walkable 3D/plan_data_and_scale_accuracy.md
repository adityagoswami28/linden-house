# Plan data models and scale accuracy: 2D floor plan to dimensionally exact 3D on the web

Research date: 2026-12-07. Versions below were read from the npm registry and the GitHub API on that date. Where a claim rests only on a search-result summary (the page itself was not opened or could not be read), it is marked "(search summary only)".

## 1. What data model do floor-plan tools use?

### Takeaway
Almost every tool stores a wall as a centre-line segment between two points plus a thickness and a height, and stores a door or window as a child of that wall with a position along it, a width, and a vertical extent. They differ mainly in units (cm, mm or m), in whether rooms are authored or derived from wall loops, and in whether the y axis points down (screen) or up.

### Cited Findings

#### Comparison table

| Tool | Status on 2026-12-07 | Units, axes | Walls | Rooms | Openings | Furniture |
|---|---|---|---|---|---|---|
| blueprint3d (furnishup) | Stale: last push 2021-01-20, depends on `three ^0.69.0` | cm for wall height/thickness (config comments), display unit defaults to inch | `corners: {id: {x, y}}` + `walls: [{corner1, corner2, frontTexture, backTexture}]`; thickness (10) and height (250) come from a global config, not per wall in the saved file | Derived: `findRooms(corners)` walks the corner graph | "Wall items" attached to a wall; cut as `shape.holes` in the wall face | `items: [{item_name, item_type, model_url, xpos, ypos, zpos, rotation, scale_x/y/z, fixed}]` |
| react-planner (cvdlab) | Stale: last push 2024-04-20, npm 2.0.6 published 2022-06, pins `three 0.94.0`, `react 16.8.5` | `Scene.unit` default `'cm'`; mm/cm/m/in/ft/mi constants | `Layer.vertices` (x, y) + `Layer.lines` (two vertex ids, `holes` list); thickness and height are `properties` with a `length` | `Layer.areas` (vertex id list), found by an inner-cycles graph utility | `Hole {offset, line}` plus `properties.width/height/altitude`; `offset` is a 0..1 ratio along the line | `Item {x, y, rotation}` + properties |
| Pascal Editor (pascalorg/editor) | Very active: pushed 2026-12-07, 26,056 stars, MIT, `@pascal-app/core` 1.1.6 | Metres; wall points are `[x, z]` in level coordinates | `WallNode {start: [x,z], end: [x,z], thickness?, height?, curveOffset?, children[], frontSide, backSide}` | `ZoneNode {polygon: [[x,z]...], holes, autoFromWalls, boundaryWallIds}` | `DoorNode` / `WindowNode` with `wallId`, `position` (centre, wall-local), `width`, `height` | `ItemNode {position, rotation, scale, asset.dimensions [w,h,d], attachTo?, wallT?}` |
| FloorspaceJS (NREL, now NatLabRockies) | Low activity: last release v0.8.0 2018-06-27, last push 2026-02-09 | "Drawing units" set in `project.config.units` | Zero-thickness topology: `vertices`, `edges` (two vertex ids), `faces` (edge ids + order). No thickness field | `Space.face_id` points at a face | `windows/doors: [{window_definition_id, edge_id, alpha}]`; definitions hold `width`, `height`, `sill_height` | None (energy-model tool) |
| Sweet Home 3D | Version not checked (see Gaps) | Lengths converted from centimetres (`LengthUnit.centimeterToUnit`) | `wall {xStart, yStart, xEnd, yEnd, thickness, height?, heightAtEnd?, arcExtent?, wallAtStart?, wallAtEnd?}` | `room` = list of `point {x, y}`, independent of walls | `doorOrWindow` is a furniture piece with `wallThickness`, `wallDistance`, `cutOutShape`, `boundToWall` | `pieceOfFurniture` with position, `elevation`, `angle` |
| Floorplanner FML v3 | Documented public format | Centimetres; x left-to-right, y top-to-bottom; rotation in degrees | `{a: {x,y}, b: {x,y}, c?, az: {z,h}, bz: {z,h}, thickness, balance (0..1), openings[], decor}` | `areas[].poly` on wall edges (not centre-lines), generated when walls enclose a space | Inside the wall: `{type, refid, width, z, z_height, t (0..1)}` | `items: [{x, y, z, refid, width, height, z_height, rotation, mirrored?}]` |
| Archilogic Space Graph | Commercial | Not stated on the page read | `element:wall {edge, parameters: {height, offset, width}, elements[]}` on a graph of vertices/edges/faces | Faces of the spatial graph are spaces | `element:opening {parameters: {position: [..], dimensions: [..]}}` nested in a wall, may contain a door or window | `element:asset {position: [x,y,z], rotation, product}` |
| IFC / web-ifc / That Open | Active: web-ifc 0.0.81, @thatopen/components 3.6.0, @thatopen/fragments 3.6.1 | Per-file units | `IfcWall`; `IfcWallStandardCase` needs an 'Axis' and a 'Body' representation | `IfcSpace` | `IfcWall --IfcRelVoidsElement--> IfcOpeningElement --IfcRelFillsElement--> IfcWindow/IfcDoor` | Furnishing elements |
| ArchLang | Very active: npm `@chanmeng666/archlang` 1.72.1 modified 2026-12-07, MIT, 322 stars | Millimetres; origin top-left, +y down | `wall <category> thickness <mm> { (x,y) (x,y) ... [close] }`, or derived: `walls from rooms exterior 200 partition 100` | First-class: `room at (x,y) size WxH`, relational (`right-of`), or `room polygon` | `door|window on <wall|room.edge> at <pos> width <mm> [sill] [head]` | `furniture <category> at (x,y) | against wall | in <room> anchor ... [size WxH] [rotate 0|90|180|270]` |
| Apple RoomPlan | Native capture only | Not stated on the pages read | `CapturedRoom.walls: [Surface]` with `dimensions` (bounding box), `transform` (4x4), `polygonCorners`, `curve` | `sections`, `floors` | `doors`, `windows`, `openings` are Surfaces with `parentIdentifier` | `objects: [Object]` with `dimensions`, `transform`, `category`, `parentIdentifier` |
| CubiCasa5k | Dataset repo, last push 2026-11-08, CC BY-NC 4.0 | Image pixels (see Gaps on scale) | SVG elements with `id="Wall"` / `id="Railing"`, read as polygons | SVG elements with `class="Space <type>"` | SVG elements with `id="Window"` / `id="Door"` as polygons | `class="FixedFurniture <type>"` |

#### Per-tool evidence

- blueprint3d's saved floor plan holds only `corners` (id to x, y) and `walls` (`corner1`, `corner2`, `frontTexture`, `backTexture`); per-wall thickness is not serialised. — [floorplan.ts](https://github.com/furnishup/blueprint3d/blob/master/src/model/floorplan.ts)
- blueprint3d's config comments say "The initial wall height in cm" and "The initial wall thickness in cm", with defaults `wallHeight: 250`, `wallThickness: 10`, `dimUnit: dimInch`. — [configuration.ts](https://github.com/furnishup/blueprint3d/blob/master/src/core/configuration.ts)
- blueprint3d items serialise as `item_name, item_type, model_url, xpos, ypos, zpos, rotation, scale_x, scale_y, scale_z, fixed`. — [model.ts](https://github.com/furnishup/blueprint3d/blob/master/src/model/model.ts)
- blueprint3d's "Half Edges are created by Room. Once rooms have been identified, Half Edges are created for each interior wall. A wall can have two half edges if it is visible from both sides"; each half edge has `offset = wall.thickness / 2.0`. — [half_edge.ts](https://github.com/furnishup/blueprint3d/blob/master/src/model/half_edge.ts)
- blueprint3d was last pushed 2021-01-20 and its package.json depends on `three ^0.69.0`. — [repo](https://github.com/furnishup/blueprint3d), [package.json](https://github.com/furnishup/blueprint3d/blob/master/package.json)
- react-planner's records: `Vertex {x, y, lines, areas}`, `Line {vertices, holes}`, `Hole {offset, line}`, `Area {vertices, holes}`, `Item {x, y, rotation}`, `Layer {altitude, vertices, lines, holes, areas, items}`, `Scene {unit: 'cm', layers, width: 3000, height: 2000}`. — [models.js](https://github.com/cvdlab/react-planner/blob/master/src/models.js)
- react-planner's 3D wall builder computes `holeDistance = offset * distance`, so `Hole.offset` is a fraction of the wall length; hole size comes from `properties.width.length`, `height.length`, `altitude.length`. — [wall-factory-3d.js](https://github.com/cvdlab/react-planner/blob/master/src/catalog/factories/wall-factory-3d.js)
- react-planner npm 2.0.6 was last published 2022-06-26 and pins `three 0.94.0`, `react 16.8.5`, `immutable 3.8.2`. — [npm](https://www.npmjs.com/package/react-planner), [package.json](https://github.com/cvdlab/react-planner/blob/master/package.json)
- Pascal's `WallNode` describes itself: "thickness: TOTAL thickness in meters", "height: height in meters", "start: start point of the wall in level coordinate system", "frontSide is the +normal side, normal = perp(end - start)"; its `children` array holds item, door and window ids. — [wall.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/schema/nodes/wall.ts)
- Pascal's defaults: `DEFAULT_WALL_THICKNESS = 0.1`, `DEFAULT_WALL_HEIGHT = 2.5`. — [wall-footprint.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/systems/wall/wall-footprint.ts)
- Pascal's `DoorNode`: "position: center of the door in wall-local coordinate system (Y = height/2, always at floor)", `width` default 0.9, `height` default 2.1, `wallId`, `side: 'front' | 'back'`. — [door.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/schema/nodes/door.ts)
- Pascal's `WindowNode`: "position: center of the window in wall-local coordinate system", `width` default 1.5, `height` default 1.5, `wallId`; "the wall cutout stays width × height". — [window.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/schema/nodes/window.ts)
- Pascal's `ZoneNode`: `polygon` is "array of [x, z] coordinates", with `holes`, `autoFromWalls`, `boundaryWallIds`; "Procedural room zones retain the walls that prove their enclosure. The stored polygon remains a fallback for missing or temporarily open walls." — [zone.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/schema/nodes/zone.ts)
- Pascal's `ItemNode`: `asset.dimensions` is `[w, h, d]`, `attachTo: 'wall' | 'wall-side' | 'ceiling'`, `wallT` is "0-1 parametric position along wall". Every node extends `BaseNode {id, type, name?, parentId}`. — [item.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/schema/nodes/item.ts), [base.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/schema/base.ts)
- Pascal is "Built with React Three Fiber and WebGPU"; `@pascal-app/core` 1.1.6 depends on `zod >=4.6.7 <4.7`, `polygon-clipping 0.15.7`, `three ^0.187`; `@pascal-app/viewer` depends on `three-bvh-csg ^0.0.18`, `three-mesh-bvh ~0.9.18`, `@react-three/fiber ^9`, `@react-three/drei ^10`. — [README](https://github.com/pascalorg/editor/blob/main/README.md), [core package.json](https://github.com/pascalorg/editor/blob/main/packages/core/package.json), [viewer package.json](https://github.com/pascalorg/editor/blob/main/packages/viewer/package.json)
- Pascal ships an `ifc-converter` package that "converts IFC files into Pascal scene graphs". — [README](https://github.com/pascalorg/editor/blob/main/README.md)
- FloorspaceJS geometry is `vertices {id, x, y, edge_ids}`, `edges {id, vertex_ids, face_ids}`, `faces {id, edge_ids, edge_order}`; doors and windows are `{definition_id, edge_id, alpha}` where alpha is "Distance along edge to center point of window, starting from first vertex of edge at a = 0 and ending at second"; window definitions carry `sill_height`, `height`, `width` "In drawing units"; a story carries `floor_to_ceiling_height`. — [geometry_schema.json](https://github.com/NatLabRockies/floorspace.js/blob/develop/schema/geometry_schema.json)
- The NREL/floorspace.js repo now resolves to NatLabRockies/floorspace.js; latest release v0.8.0 is dated 2018-06-27. — [repo](https://github.com/NatLabRockies/floorspace.js)
- Sweet Home 3D's file DTD defines `wall` attributes `xStart, yStart, xEnd, yEnd, height, heightAtEnd, thickness, arcExtent, wallAtStart, wallAtEnd`; `room` is a list of `point {x, y}`; `doorOrWindow` adds `wallThickness, wallDistance, wallWidth, wallLeft, wallHeight, wallTop, wallCutOutOnBothSides, cutOutShape, boundToWall`. — [SweetHome3D.dtd](https://www.sweethome3d.com/SweetHome3D.dtd)
- Sweet Home 3D's `Wall.getPoints()` "Returns the points of each corner of a wall not including its baseboards"; for a straight wall "the points at index 0 and 3 indicates the start of the wall". — [Wall javadoc](http://www.sweethome3d.com/javadoc/com/eteks/sweethome3d/model/Wall.html)
- Sweet Home 3D's `LengthUnit` converts from centimetres (`centimeterToUnit`, `centimeterToInch`, `centimeterToFoot`). — [LengthUnit javadoc](http://www.sweethome3d.com/javadoc/com/eteks/sweethome3d/model/LengthUnit.html)
- Floorplanner FML v3: coordinates in cm, x left to right, y top to bottom; wall `a`/`b` are centre-line endpoints, `balance` (0..1) sets how thickness splits either side of the centre-line; opening `t` is 0..1 ("At 0, the opening's middle sits over endpoint a"); `areas[].poly` lies "on wall edges, not centerlines". — [FML v3 specification](https://floorplanner.readme.io/reference/v30-specification)
- Archilogic: a wall "references an edge, and its parameters are height, offset, and width"; its profile is "derived from its width, its offset, and any connected walls"; an `element:opening` has `position` and `dimensions` and is nested inside a wall. — [Space Graph elements](https://developers.archilogic.com/space-graph/elements)
- Archilogic's help centre says structural objects (walls, doors, windows) are not exposed in the Space API (search summary only). — [Model structure](https://help.archilogic.com/knowledge/model-structure)
- IFC: an opening is made by `IfcWall o-- IfcRelVoidsElement --o IfcOpeningElement`, then filled by `IfcOpeningElement o-- IfcRelFillsElement --o IfcWindow`; both are one-to-one (search summary only). — [IfcRelFillsElement (IFC4.3)](https://ifc43-docs.standards.buildingsmart.org/IFC/RELEASE/IFC4x3/HTML/lexical/IfcRelFillsElement.htm), [IfcOpeningElement (IFC2x3)](https://iaiweb.lbl.gov/Resources/IFC_Releases/R2x3_final/ifcproductextension/lexical/ifcopeningelement.htm)
- `IfcWallStandardCase` requires an 'Axis' and a 'Body' shape representation and is marked deprecated in IFC4.3 (search summary only). — [IfcWallStandardCase (IFC4.3)](https://ifc43-docs.standards.buildingsmart.org/IFC/RELEASE/IFC4x3/HTML/lexical/IfcWallStandardCase.htm)
- web-ifc is 0.0.81 on npm (MPL-2.0, GitHub release 0.81 dated 2026-11-23); @thatopen/components 3.6.0; @thatopen/fragments 3.6.1. — [web-ifc npm](https://www.npmjs.com/package/web-ifc), [engine_web-ifc](https://github.com/ThatOpen/engine_web-ifc), [@thatopen/components npm](https://www.npmjs.com/package/@thatopen/components)
- ArchLang rules: "Units are millimetres", "Origin is top-left; +x goes right, +y goes DOWN", "Doors and windows must lie ON a wall segment (on its centerline)". Heights are data only: `height 3000` "DRAWS NOTHING"; defaults are "3000 storey, 2100 door head, 900/2100 window sill/head". — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)
- ArchLang compiles to SVG, DXF, PDF, PNG and ASCII, and to "Plan JSON"; it has no 3D output in its command list. — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md), [playground](https://playground.archlang.uk/)
- ArchLang reports two areas per room: "floor area: `net_area_m2`; `area_m2` runs to wall centrelines". — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)
- RoomPlan's `CapturedRoom` has `walls`, `doors`, `windows`, `openings`, `floors` (arrays of `Surface`) and `objects`; a `Surface` has `category`, `confidence`, `dimensions` ("A bounding box that contains the surface"), `transform` ("A matrix that defines the surface's position and orientation"), `parentIdentifier`, `polygonCorners`, `curve`, `completedEdges`. — [CapturedRoom](https://developer.apple.com/documentation/roomplan/capturedroom), [CapturedRoom.Surface](https://developer.apple.com/documentation/roomplan/capturedroom/surface)
- RoomPlan's USDZ export has three options: `parametric` ("a collection of size-dependent primitives"), `mesh` ("size-independant triangles that connect to form a mesh") and `model`. Only mesh and model give "Windows, doors, and other openings cut out of wall geometry" and "Polygonal walls". — [USDExportOptions](https://developer.apple.com/documentation/roomplan/capturedroom/usdexportoptions)
- CubiCasa5k is "5000 samples annotated into over 80 floorplan object categories", annotated "by using polygons for separating the different objects". Its loader reads SVG elements by `id` (`Wall`, `Railing`, `Window`, `Door`) and by `class` (`Space <type>`, `FixedFurniture <type>`). Licence is CC BY-NC 4.0. — [paper](https://arxiv.org/abs/1904.01920), [house.py](https://github.com/CubiCasa/CubiCasa5k/blob/master/floortrans/loaders/house.py), [LICENSE](https://github.com/CubiCasa/CubiCasa5k/blob/master/LICENSE)

### Inferences
- Three opening-position conventions exist: a 0..1 fraction of wall length (react-planner `offset`, FML `t`, FloorspaceJS `alpha`, Pascal `wallT` for items), a metric distance along the wall to the opening centre (ArchLang `at <pos>`, Pascal `position` in wall-local metres), and a free world position that is only loosely bound to a wall (Sweet Home 3D, RoomPlan). The metric-distance form is the only one that survives a wall being lengthened without the opening silently moving, so it is the best fit when scale fidelity is the goal.
- Centre-line + thickness is the dominant wall model. Polygon walls appear only where the data came from pixels or scans (CubiCasa5k, RoomPlan mesh export, Archilogic `boundaryWall`).
- Because FloorspaceJS edges have no thickness, its room areas are centre-line areas. Floorplanner and ArchLang both distinguish face-to-face (net) area from centre-line area. A plan label such as "Bedroom 3.25 x 3.25" is nearly always a face-to-face figure, so a schema must say which one its numbers mean.
- Sweet Home 3D's doors are furniture with a cut-out shape and a `boundToWall` flag; the DTD attribute list read here shows no wall id on `doorOrWindow`, which suggests the wall is found geometrically. That is the weakest form of parenting for an agent to author.
- blueprint3d and react-planner are too old to build on (three r69 and r94 against r187 today). They are useful only as reference for their data shapes and their room-finding code.

### Gaps
- Planner 5D, Homestyler and HomeByMe: no public project-file schema was found. Planner 5D's `.p5d` format is undocumented; its developer pages cover an API only. "homeidea" could not be identified as a specific product with public documentation.
- Units are not stated on the Archilogic elements page or the RoomPlan pages read. RoomPlan `Surface.Category` cases could not be read (the JSON endpoint returned nothing).
- The current Sweet Home 3D release number and its Java source for wall joining (`wallAtStart` / `wallAtEnd` handling inside `getPoints`) were not checked.
- That Open Engine's own in-memory model (Fragments) was not examined; only package versions were confirmed.
- No JSON example appears on the FML v3 page; field names above come from its TypeScript-style definitions.

## 2. What is the cleanest minimal JSON schema an agent could author by hand?

### Takeaway
Use metres, y-up plan coordinates, shared corner nodes, walls as node-to-node centre-line segments with a thickness, openings parented to a wall by a metric offset from the wall's start node, rooms as loops of node ids with the expected clear dimensions attached as a check, and furniture as a footprint with a centre position and a rotation. Everything else (mitred wall polygons, net room polygons, opening world positions) should be derived by code, never typed.

### Cited Findings
- Shared-corner models are used by blueprint3d (`corners` + `walls` referencing `corner1`/`corner2`), react-planner (`vertices` + `lines`), FloorspaceJS (`vertices` + `edges`) and Archilogic (edges on a spatial graph). — [blueprint3d floorplan.ts](https://github.com/furnishup/blueprint3d/blob/master/src/model/floorplan.ts), [react-planner models.js](https://github.com/cvdlab/react-planner/blob/master/src/models.js), [FloorspaceJS schema](https://github.com/NatLabRockies/floorspace.js/blob/develop/schema/geometry_schema.json), [Archilogic elements](https://developers.archilogic.com/space-graph/elements)
- Pascal's schema is metres throughout and is validated with zod (`zod >=4.6.7 <4.7`). — [wall.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/schema/nodes/wall.ts), [core package.json](https://github.com/pascalorg/editor/blob/main/packages/core/package.json)
- ArchLang's advice for agents is "rooms first": "Write the rooms (a corridor is a room), let `walls from rooms` derive every wall, and host each opening by the rooms it joins." — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)
- ArchLang lists as a common agent mistake: "Furniture floated at a guessed `at`, or an `inset` hand-computed from a wall thickness"; its fix is to place it "`in <room> anchor <9-point> [flush] [inset]` or `against wall <id>` — closed-form, never names a thickness." — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)
- ArchLang refuses an opening whose jamb is closer than `max(100, t/2)` mm to a meeting wall's face (`E_OPENING_NIB`), and errors when a sill is at or above the head (`E_SILL_ABOVE_HEAD`) or an opening head is above its wall (`E_OPENING_ABOVE_WALL`). — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)
- Floorplanner's wall has a `balance` value (0..1) for how thickness splits about the centre-line; Archilogic's wall has an `offset`. — [FML v3](https://floorplanner.readme.io/reference/v30-specification), [Archilogic elements](https://developers.archilogic.com/space-graph/elements)
- Current validator libraries: zod 4.6.7, ajv 8.20.0. — [zod npm](https://www.npmjs.com/package/zod), [ajv npm](https://www.npmjs.com/package/ajv)

### Inferences
The example below is my own construction, built from the patterns above. All arithmetic was checked by hand: the three centre-line room areas sum to the 8.0 x 6.0 envelope (27.60 + 11.56 + 8.84 = 48.00 m²), and the three net areas sum to the interior clear area minus the partitions (25.81 + 10.5625 + 7.9625 = 44.335 m² = 7.8 x 5.8 - 0.58 - 0.325).

```json
{
  "schema": "apartment-plan/1",
  "units": "m",
  "axes": { "x": "east", "y": "north", "origin": "south-west corner, on wall centre-lines" },
  "defaults": { "wallHeight": 2.5, "doorHeight": 2.1 },
  "nodes": {
    "n1": [0.0, 0.0], "n2": [4.6, 0.0], "n3": [8.0, 0.0], "n4": [8.0, 3.4],
    "n5": [8.0, 6.0], "n6": [4.6, 6.0], "n7": [0.0, 6.0], "n8": [4.6, 3.4]
  },
  "walls": [
    { "id": "w1",  "a": "n1", "b": "n2", "thickness": 0.2, "kind": "exterior" },
    { "id": "w2",  "a": "n2", "b": "n3", "thickness": 0.2, "kind": "exterior" },
    { "id": "w3",  "a": "n3", "b": "n4", "thickness": 0.2, "kind": "exterior" },
    { "id": "w4",  "a": "n4", "b": "n5", "thickness": 0.2, "kind": "exterior" },
    { "id": "w5",  "a": "n5", "b": "n6", "thickness": 0.2, "kind": "exterior" },
    { "id": "w6",  "a": "n6", "b": "n7", "thickness": 0.2, "kind": "exterior" },
    { "id": "w7",  "a": "n7", "b": "n1", "thickness": 0.2, "kind": "exterior" },
    { "id": "w8",  "a": "n2", "b": "n8", "thickness": 0.1, "kind": "interior" },
    { "id": "w9",  "a": "n8", "b": "n6", "thickness": 0.1, "kind": "interior" },
    { "id": "w10", "a": "n8", "b": "n4", "thickness": 0.1, "kind": "interior" }
  ],
  "openings": [
    { "id": "d1",   "type": "door",   "wall": "w7", "offset": 1.2, "width": 0.9, "sill": 0.0, "height": 2.1, "hinge": "a", "swingInto": "living" },
    { "id": "d2",   "type": "door",   "wall": "w8", "offset": 2.6, "width": 0.8, "sill": 0.0, "height": 2.1, "hinge": "b", "swingInto": "bedroom" },
    { "id": "d3",   "type": "door",   "wall": "w9", "offset": 0.7, "width": 0.7, "sill": 0.0, "height": 2.1, "hinge": "a", "swingInto": "bath" },
    { "id": "win1", "type": "window", "wall": "w1", "offset": 2.3, "width": 1.8, "sill": 0.9, "height": 1.2 },
    { "id": "win2", "type": "window", "wall": "w3", "offset": 1.7, "width": 1.2, "sill": 0.9, "height": 1.2 },
    { "id": "win3", "type": "window", "wall": "w5", "offset": 1.7, "width": 0.6, "sill": 1.5, "height": 0.6 }
  ],
  "rooms": [
    { "id": "living",  "name": "Living / kitchen", "loop": ["n1", "n2", "n8", "n6", "n7"], "expect": { "clear": [4.45, 5.80], "netArea": 25.81 } },
    { "id": "bedroom", "name": "Bedroom",          "loop": ["n2", "n3", "n4", "n8"],       "expect": { "clear": [3.25, 3.25], "netArea": 10.56 } },
    { "id": "bath",    "name": "Bathroom",         "loop": ["n8", "n4", "n5", "n6"],       "expect": { "clear": [3.25, 2.45], "netArea": 7.96 } }
  ],
  "furniture": [
    { "id": "counter",  "type": "kitchen_counter", "room": "living",  "size": [3.0, 0.6, 0.9],  "at": [0.4, 1.6],    "rotation": 90 },
    { "id": "sofa",     "type": "sofa_3",          "room": "living",  "size": [2.2, 0.9, 0.85], "at": [2.3, 5.45],   "rotation": 0 },
    { "id": "table",    "type": "dining_table",    "room": "living",  "size": [1.2, 0.8, 0.75], "at": [2.6, 2.6],    "rotation": 0 },
    { "id": "bed",      "type": "bed_160x200",     "room": "bedroom", "size": [1.6, 2.0, 0.5],  "at": [6.275, 1.1],  "rotation": 0 },
    { "id": "wardrobe", "type": "wardrobe",        "room": "bedroom", "size": [1.2, 0.6, 2.1],  "at": [7.3, 3.05],   "rotation": 0 },
    { "id": "wc",       "type": "wc",              "room": "bath",    "size": [0.4, 0.7, 0.42], "at": [7.5, 5.55],   "rotation": 0 },
    { "id": "shower",   "type": "shower",          "room": "bath",    "size": [0.9, 0.9, 2.0],  "at": [5.1, 5.45],   "rotation": 0 },
    { "id": "basin",    "type": "basin",           "room": "bath",    "size": [0.6, 0.5, 0.85], "at": [7.0, 3.7],    "rotation": 0 }
  ]
}
```

Field meanings to state in the build prompt:
- `nodes` are wall centre-line corners. Every wall runs node to node, so a wall that meets another mid-span must be split there (w1/w2 are one physical wall split at n2). This makes every junction an explicit shared node and removes T-junction detection from the build.
- `openings[].offset` is metres from node `a` to the opening centre, measured along the centre-line. `sill` is metres from finished floor to the bottom of the opening; `height` is the opening's own height, so head = sill + height.
- `rooms[].loop` is counter-clockwise. The net (face-to-face) polygon is derived by moving each edge inwards by half the thickness of the wall on that edge. `expect` holds the numbers printed on the source plan, used only by tests.
- `furniture[].size` is `[width along local x, depth along local y, height]`; `at` is the footprint centre in plan metres; `rotation` is degrees counter-clockwise seen from above.
- A single plan-to-world function should do the axis change (plan `[x, y]` to three.js `(x, 0, -y)`) and a single plan-to-SVG function should do the y flip. No other code should touch axes.
- Possible later additions, each seen in a real tool: wall `height` override, wall `balance`/offset (FML, Archilogic), wall arcs (ArchLang, Sweet Home 3D, Pascal `curveOffset`), room-relative furniture anchors (ArchLang).

### Gaps
- No published, widely adopted "minimal apartment JSON" standard was found; the schema above is a synthesis, not a standard. ArchLang mentions importing "an OpenPlan3D plan (JSON)", which was not investigated.
- Whether authoring rooms first and deriving walls (ArchLang's recommendation) is more reliable for an LLM than authoring nodes and walls directly was not tested.

## 3. How are walls built in Three.js from such data?

### Takeaway
The current open-source reference (Pascal Editor) computes a mitred 2D footprint polygon per wall, extrudes it upwards with `THREE.ExtrudeGeometry` (bevel off), and subtracts door and window cutters with three-bvh-csg. Older tools either draw wall faces as flat shapes with holes (blueprint3d) or use one box per wall with BSP subtraction (react-planner); the box method leaves overlaps or gaps at corners.

### Cited Findings

#### Versions checked on 2026-12-07
- three 0.187.0 (r187, released 2026-10-30). — [npm](https://www.npmjs.com/package/three), [releases](https://github.com/mrdoob/three.js/releases)
- three-bvh-csg 0.0.19 (2026-11-24), peer dependencies `three >=0.179.0`, `three-mesh-bvh >=0.9.11`; three-mesh-bvh 0.10.0. — [three-bvh-csg npm](https://www.npmjs.com/package/three-bvh-csg), [three-mesh-bvh npm](https://www.npmjs.com/package/three-mesh-bvh)
- three-csg-ts 3.2.0, last published 2024-05-28 (stale). — [npm](https://www.npmjs.com/package/three-csg-ts), [repo](https://github.com/samalexander/three-csg-ts)
- manifold-3d 3.5.5 (2026-11-13), "Geometry library for topological robustness". — [npm](https://www.npmjs.com/package/manifold-3d)
- earcut 3.2.4; @react-three/fiber 9.8.2; @react-three/drei 10.7.9. — [earcut npm](https://www.npmjs.com/package/earcut), [fiber npm](https://www.npmjs.com/package/@react-three/fiber), [drei npm](https://www.npmjs.com/package/@react-three/drei)

#### Extrusion
- `ExtrudeGeometry` options and defaults in r187: `curveSegments=12`, `steps=1`, `depth=1`, `bevelEnabled=true`, `bevelThickness=0.2`, `bevelSize=bevelThickness-0.1`, `bevelOffset=0`, `bevelSegments=3`, `extrudePath`, `UVGenerator`. — [ExtrudeGeometry.js r187](https://github.com/mrdoob/three.js/blob/r187/src/geometries/ExtrudeGeometry.js)
- `Shape` "Defines an arbitrary 2d shape plane using paths with optional holes"; holes go in `shape.holes`. — [Shape.js r187](https://github.com/mrdoob/three.js/blob/r187/src/extras/core/Shape.js)
- Pascal builds each wall as `new THREE.Shape()` from the mitred footprint, then `new THREE.ExtrudeGeometry(footprint, { depth: height, bevelEnabled: false })`, then `geometry.rotateX(-Math.PI / 2)`; its comment notes "after rotateX(-PI/2), shape.y becomes -geometry.z". — [wall-geometry.ts](https://github.com/pascalorg/editor/blob/main/packages/viewer/src/systems/wall/wall-geometry.ts)
- Pascal's stated approach: "Generates extruded wall geometry with mitering and cutouts. Key insight from demo: polygon is built in WORLD coordinates first, then we transform to wall-local for the 3D mesh." — [wall-geometry.ts](https://github.com/pascalorg/editor/blob/main/packages/viewer/src/systems/wall/wall-geometry.ts)
- Pascal re-projects wall UVs "in WORLD space (1 UV unit = 1 m) so the finish tiles continuously across adjacent walls ... instead of THREE's `ExtrudeGeometry` UVs, which restart at each wall's own start/end". — [wall-geometry.ts](https://github.com/pascalorg/editor/blob/main/packages/viewer/src/systems/wall/wall-geometry.ts)
- blueprint3d does not build solid walls: `makeWall` creates a `THREE.Shape` for each wall face, pushes one `THREE.Path` per wall item into `shape.holes` ("add holes for each wall item"), and uses `THREE.ShapeGeometry`; separate "filler" shapes close the top and ends. — [three/edge.ts](https://github.com/furnishup/blueprint3d/blob/master/src/three/edge.ts)
- react-planner builds each wall as one `BoxGeometry(distance, height, thickness)` and, per hole, subtracts a `BoxGeometry(holeWidth, holeHeight, thickness)` with a bundled `ThreeBSP`. — [wall-factory-3d.js](https://github.com/cvdlab/react-planner/blob/master/src/catalog/factories/wall-factory-3d.js)

#### Mitred corners and junctions
- Pascal: "Miter joints are line-line intersections, so the joint point sits a distance ≈ halfThickness / sin(θ) from the junction, where θ is the angle between the two walls. As θ → 0 ... that distance runs away to infinity and the wall renders as an infinite spike. Cap the joint at this multiple of the wall half-thickness; beyond it we fall back to a square (butt) joint". The cap is `MITER_LIMIT = 10` ("a 0.1 m wall keeps mitering down to ~11°"). — [wall-mitering.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/systems/wall/wall-mitering.ts)
- Pascal groups wall endpoints into junctions by snapping with `TOLERANCE = 0.001` (metres), then runs a second pass to "detect T-junctions (walls passing through junction points)", using a 2 m uniform grid to prefilter; the naive pass took 584 ms on 1,081 walls and the grid version 11 ms. — [wall-mitering.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/systems/wall/wall-mitering.ts)
- Pascal's footprint function `getWallPlanFootprint(wallNode, miterData)` returns the wall's plan polygon; at a T-junction the end is closed by "several [points] where a T-junction's closing path goes around the joint". It lives in the core package, and the viewer imports it. — [wall-footprint.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/systems/wall/wall-footprint.ts)
- blueprint3d finds each wall face's corner by `halfAngleVector(prev, next)`: it takes the counter-clockwise angle between adjacent edges and uses the cosine and sine of half that angle to offset the corner along the bisector; a missing neighbour is replaced by a mirrored copy of the edge ("make the best of things if we dont have prev or next"). — [half_edge.ts](https://github.com/furnishup/blueprint3d/blob/master/src/model/half_edge.ts)
- A three.js forum user who extruded one `THREE.Shape` per wall line reports that thick walls break at corners and that a mitre "is not working for walls that are out of shapes"; the thread has no answer. — [Better edges of walls](https://discourse.threejs.org/t/better-edges-of-walls/73746)
- Archilogic also derives the wall profile "from its width, its offset, and any connected walls". — [Space Graph elements](https://developers.archilogic.com/space-graph/elements)

#### Cutting openings
- three-bvh-csg API: `Brush` (extends `Mesh`), `Evaluator` with `.evaluate(brushA, brushB, operation, target)`, operations `ADDITION, SUBTRACTION, REVERSE_SUBTRACTION, DIFFERENCE, INTERSECTION, HOLLOW_SUBTRACTION, HOLLOW_INTERSECTION`; evaluator options `attributes` (default `['position', 'uv', 'normal']`), `useGroups`, `consolidateGroups`, `useCDTClipping` (experimental). — [three-bvh-csg README](https://github.com/gkjohnson/three-bvh-csg)
- three-bvh-csg limits: brush geometry must be two-manifold / watertight; "All geometry should use the same attributes and types"; results "may not be fully two-manifold"; results use `drawRange`, which can break three.js exporters; the README calls the library "experimental, in progress" and points to Manifold for more robust CAD operations. It claims to be "More than 100 times faster" than BSP-based CSG in complex cases (author's claim). — [three-bvh-csg README](https://github.com/gkjohnson/three-bvh-csg)
- Pascal uses one shared `Evaluator` with `attributes = ['position', 'normal', 'uv', 'uv2']`, unions cutters with `ADDITION` first, then subtracts once; it notes "Long unions of coplanar openings can grow explosively; subtract these directly." — [wall-geometry.ts](https://github.com/pascalorg/editor/blob/main/packages/viewer/src/systems/wall/wall-geometry.ts)
- Pascal makes a box cutter deeper than the solid it cuts: `const depth = maxZ - minZ + 0.2` before `new THREE.BoxGeometry(opening.width, height, depth)` and `SUBTRACTION`. — [wall-geometry.ts](https://github.com/pascalorg/editor/blob/main/packages/viewer/src/systems/wall/wall-geometry.ts)
- A forum user cutting openings in an L-shaped wall outline found that an extruded shape with a hole misbehaved under CSG; what worked was "I created the outer shape first and then subtracted the inner shape using CSG". The CSG library author pointed to three-bvh-csg and Manifold as alternatives. — [Issues with CSG subtraction](https://discourse.threejs.org/t/issues-with-csg-subtraction-rectangular-vs-l-shaped-floor-plans/73374)

#### Z-fighting
- `Material.polygonOffset` (default false), `polygonOffsetFactor` (default 0) and `polygonOffsetUnits` (default 0) exist on every material; the docs describe polygon offset as useful "for applying decals to surfaces, and for rendering solids with highlighted edges". — [Material.js r187](https://github.com/mrdoob/three.js/blob/r187/src/materials/Material.js)
- `WebGLRenderer` accepts `logarithmicDepthBuffer` ("It may be necessary to use this if dealing with huge differences in scale in a single scene") and `reversedDepthBuffer` ("Requires the `EXT_clip_control` extension"). — [WebGLRenderer.js r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/WebGLRenderer.js)
- Forum advice: "Keep your far value no more than 100 times your near value, and you probably won't ever have z-fighting issues"; near 0.001 with far 10000 "will give you Lots of z-fighting" (search summary only). — [Fix z fighting issues](https://discourse.threejs.org/t/fix-z-fighting-issues/13506)
- Forum reports that polygon offset "adds an artificial z-offset" that can look wrong from some angles, and that it has no effect on lines (search summary only). — [polygon offset thread](https://discourse.threejs.org/t/the-polygon-offset-is-not-correct-when-viewed-from-the-front/57631), [lines thread](https://discourse.threejs.org/t/how-to-fix-z-fighting-of-lines/53510)

#### A working example of the whole flow
- Tutelia (three.js r185, WebGLRenderer) stores walls as "lines with a thickness"; "Every time the plan changes, the house is rebuilt from them", covering wall joins, door and window openings, curved walls, floor slabs and stairs. The post does not say how joins or openings are computed. — [Tutelia showcase](https://discourse.threejs.org/t/tutelia-from-a-2d-floor-plan-to-a-3d-house-you-can-walk-through-in-the-browser/95545)

### Inferences
- Box-per-segment (react-planner) cannot be exact at corners: two boxes of thickness t meeting at a right angle either overlap in a t x t square (coplanar duplicate faces, which is a z-fighting source) or leave a t/2 notch. A mitred footprint removes both problems, which is why the newer tools mitre.
- For an axis-aligned apartment the mitre is simple: at an L corner each wall's two face lines are intersected with the neighbour's matching face lines. With the "split walls at every junction" rule from section 2, a T-junction becomes three wall ends at one node, and the general rule is: sort the wall ends by angle around the node, and for each adjacent pair intersect the right face line of one with the left face line of the next. Each wall end then gets two corner points (plus the node itself where three or more walls meet). This is the same construction as Pascal's and blueprint3d's, restated.
- CSG is avoidable for rectangular openings. Because every opening is a rectangle in the wall's own length-height plane, a wall can be built without booleans as: full-height pieces between openings, a sill block under each window (floor to sill), and a lintel block over each opening (head to ceiling). Only the first and last piece carry the mitred ends. The result is watertight, has no coplanar leftovers, and produces the reveals for free. This is a proposal of mine, not something a cited tool documents; Pascal uses CSG because it also supports arched and scripted cutouts.
- If CSG is used, three-bvh-csg is the maintained choice; three-csg-ts has had no release since 2024-05. Cutters should be deeper than the wall (Pascal uses +0.2 m) so that no cutter face is coplanar with a wall face.
- `bevelEnabled` defaults to true and would add 0.2 units of bevel to every wall, silently breaking dimensions. It must always be set to false.
- Z-fighting in this kind of scene comes from four places: overlapping wall boxes (fixed by mitring), a floor slab coplanar with the underside of walls (fix by building floors from the net room polygon, or by putting the slab top exactly at y = 0 and starting walls at y = 0 with the slab below), door or window filler meshes coplanar with wall faces (inset them a few millimetres), and a too-wide depth range (for a walk-through, near about 0.05 to 0.1 m and far about 100 m keeps the ratio sane). Polygon offset should be the last resort, kept for decals and outlines.

### Gaps
- No three.js forum thread with a complete, accepted mitre implementation was found; the best sources are the Pascal and blueprint3d source files.
- three.js documentation pages were read from source at tag r187, not from threejs.org.
- WebGPU-specific behaviour (`WebGPURenderer`, depth options, whether three-bvh-csg output needs any change) was not checked. Pascal states it is built on WebGPU, which suggests the same geometry path works, but this was not verified.
- The Babylon.js forum thread "How to compute the corners of a wall joint?" and the three.js thread "Wall building in a level-editor" appeared in search but were not opened.

## 4. Standard real-world dimensions for defaults and sanity checks

### Takeaway
Reasonable metric defaults are: interior wall 0.10 m, exterior wall 0.15 to 0.25 m, ceiling 2.4 to 2.5 m, internal door 0.82 x 2.04 m (or 0.9 x 2.1 as a tool default), window sill 0.9 m with head at 2.1 m, counter 0.9 m high and 0.6 m deep, and eye height 1.6 m. Regional codes differ, so these are sanity ranges, not rules.

### Cited Findings

| Item | Value | Source |
|---|---|---|
| Internal wall thickness | approx. 100 mm | [Tasmanian HDS information sheet](https://assets.tasc.tas.gov.au/uploads/2026/06/HDS315118-Housing-and-Design-Information-Sheet.pdf) |
| External wall, lightweight cladding | approx. 150 mm | same |
| External wall, brick veneer | approx. 240 mm | same |
| Wall thickness, tool defaults | Pascal 0.1 m; blueprint3d 10 cm; ArchLang example "exterior 200 partition 100" (mm) | [Pascal](https://github.com/pascalorg/editor/blob/main/packages/core/src/systems/wall/wall-footprint.ts), [blueprint3d](https://github.com/furnishup/blueprint3d/blob/master/src/core/configuration.ts), [ArchLang](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md) |
| Ceiling height | 2400 mm minimum (Australia sheet) | [Tasmanian HDS sheet](https://assets.tasc.tas.gov.au/uploads/2026/06/HDS315118-Housing-and-Design-Information-Sheet.pdf) |
| Ceiling height (England) | "minimum floor to ceiling height is 2.3m for at least 75% of the Gross Internal Area" | [Nationally Described Space Standard](https://www.gov.uk/government/publications/technical-housing-standards-nationally-described-space-standard/technical-housing-standards-nationally-described-space-standard) |
| Ceiling height (US IRC R305) | 7 ft (2134 mm) habitable rooms and hallways; 6 ft 8 in bathrooms (search summary only) | [Boise IRC R305 handout](https://www.cityofboise.org/media/3924/434-irc-code-section-r305-ceiling-height.pdf) |
| Wall height, tool defaults | Pascal 2.5 m; blueprint3d 250 cm; ArchLang storey 3000 mm floor to floor | sources as above |
| Internal door | 820 mm wide x 2040 mm high | [Tasmanian HDS sheet](https://assets.tasc.tas.gov.au/uploads/2026/06/HDS315118-Housing-and-Design-Information-Sheet.pdf) |
| Accessible internal door | 850 mm clear opening | same |
| Doorway clear opening (kitchen guideline) | at least 32 in (813 mm), "This would require a minimum 2'10" (864 mm) door"; access standard 34 in (864 mm) clear, needing a 3'0" (914 mm) door | [NKBA Kitchen Planning Guidelines](https://kb.nkba.org/uploads/2022/05/Kitchen-Planning-Guidelines.pdf) |
| Egress door (US IRC R311.2) | about 32 in clear width, 78 in (1981 mm) height (search summary only) | [Austin residential review handout](https://Austintexas.gov/sites/default/files/files/Development_Services/RES_ResidentialTechnicalReviewHandout.pdf) |
| Door, tool defaults | Pascal 0.9 x 2.1 m; ArchLang door head 2100 mm | [Pascal door.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/schema/nodes/door.ts), [ArchLang](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md) |
| Window sill / head, tool default | ArchLang 900 mm sill, 2100 mm head; Pascal window 1.5 x 1.5 m | [ArchLang](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md), [Pascal window.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/schema/nodes/window.ts) |
| Kitchen bench | 600 mm deep, 900 mm high | [Tasmanian HDS sheet](https://assets.tasc.tas.gov.au/uploads/2026/06/HDS315118-Housing-and-Design-Information-Sheet.pdf) |
| Island bench with stool overhang | 900 mm deep minimum incl. 300 mm overhang, 900 mm high | same |
| Overhead cupboards | 300 mm deep, 600 mm minimum clearance above bench, typically 800 mm tall | same |
| Counter heights (US) | work counters 28 to 36 in (711 to 914 mm) and 36 to 45 in (914 to 1143 mm); seating at 30 in tables, 36 in counters, 42 in bars | [NKBA guidelines](https://kb.nkba.org/uploads/2022/05/Kitchen-Planning-Guidelines.pdf) |
| Kitchen work aisle | at least 42 in (1067 mm) one cook, 48 in (1219 mm) multiple cooks | same |
| Walkway | at least 36 in (914 mm) | same |
| Hallway (US IRC R311.6) | 3 ft (914 mm) minimum (search summary only) | [Montana 2021 IRC egress training](https://bsd.dli.mt.gov/_docs/Training/2021-IRC-Means-of-Egress-Thursday-AM.pdf) |
| Hallway, universal access | 1200 mm minimum; turning circle 1500 mm | [Tasmanian HDS sheet](https://assets.tasc.tas.gov.au/uploads/2026/06/HDS315118-Housing-and-Design-Information-Sheet.pdf) |
| Fridge | 750 x 700 mm, 1750 high (side-by-side 900 x 700) | same |
| Stove top / dishwasher / washing machine | 600 x 600 mm (dishwasher and washer 850 high) | same |
| Bath | 1700 x 750 mm, 500 high | same |
| Shower | 900 x 900 mm minimum | same |
| Toilet (wall-faced) | 650 x 365 mm, pan height 420 | same |
| Vanity basin | 500 mm deep, 850 mm to top of basin | same |
| Beds (Australia) | single 1910 x 920; double 1910 x 1380; queen 2030 x 1530; king 2030 x 1830 mm | same |
| Beds (UK) | single 91 x 191; small double 122 x 191; double 137 x 191; king 152 x 198; super king 183 x 198 cm | [Wikipedia: Bed size](https://en.wikipedia.org/wiki/Bed_size) |
| Beds (continental Europe) | 90 x 200; 140 x 200; 160 x 200; 180 x 200 cm | same |
| Beds (US) | twin 98 x 189; full 136 x 189; queen 152 x 202; king 193 x 202; California king 183 x 212 cm | same |
| Bed (India) | king 183 x 216 cm (only size listed) | same |
| Sofa, 3-seater | 2200 x 900 mm, back 850, seat 450 | [Tasmanian HDS sheet](https://assets.tasc.tas.gov.au/uploads/2026/06/HDS315118-Housing-and-Design-Information-Sheet.pdf) |
| Sofa, 2-seater / armchair | 1800 x 900 mm / 850 x 900 mm | same |
| Sofa ranges (retail guides) | 3-seater 180 to 230 cm wide, 85 to 100 cm deep, 80 to 90 cm high; "no set standards exist" (search summary only) | [Castlery sofa guide](https://www.castlery.com/us/blog/sofa-sizes-and-dimensions) |
| Dining table | 6-seater 1800 x 900, 4-seater 900 x 900, both 750 high; chair 450 x 450, seat 450 | [Tasmanian HDS sheet](https://assets.tasc.tas.gov.au/uploads/2026/06/HDS315118-Housing-and-Design-Information-Sheet.pdf) |
| Wardrobe | 600 mm minimum depth, 2100 mm or ceiling height | same |
| Bedroom size (England) | single at least 7.5 m² and 2.15 m wide; double at least 11.5 m², one double at least 2.75 m wide | [NDSS](https://www.gov.uk/government/publications/technical-housing-standards-nationally-described-space-standard/technical-housing-standards-nationally-described-space-standard) |
| Whole-flat size (England) | 1b1p 39 m² (37 with shower room); 1b2p 50; 2b3p 61; 2b4p 70; 3b4p 74 m² (single storey) | same |
| Eye height for a walking camera | "the average height of human eye level (1.6 meters)", default camera `position="0 1.6 0"` | [A-Frame camera docs](https://github.com/aframevr/aframe/blob/master/docs/components/camera.md) |

- UK bed sizes "can legally vary by up to ±2 cm". — [Wikipedia: Bed size](https://en.wikipedia.org/wiki/Bed_size)

### Inferences
- A sanity-check script can use these as ranges rather than exact values, for example: wall thickness 0.07 to 0.45 m, ceiling 2.2 to 3.2 m, door width 0.6 to 1.2 m, door height 1.95 to 2.4 m, window head no higher than the ceiling, sill 0 to 1.8 m, counter 0.85 to 0.95 m high and 0.55 to 0.65 m deep, bed length 1.9 to 2.2 m, corridor at least 0.9 m clear, habitable room at least 2.1 m in its short dimension. The limits are my own choices bracketing the cited values.
- The Tasmanian sheet is a school course reference written by an education authority. It is convenient because it is metric and complete, but it is not a building code. The NKBA and NDSS documents are primary; the IRC figures here came through secondary handouts.
- For an Indian apartment, common practice differs (thicker masonry walls, often 115 mm half-brick partitions and 230 mm external walls; king beds listed at 183 x 216 cm). The wall figures in this bullet are from general knowledge, not from a source read today.

### Gaps
- Neufert's Architects' Data was not consulted (not freely available online).
- No building-standard source was found for window sill height; only tool defaults (900 mm) support it.
- IRC values were not read from the ICC text itself. UK Approved Document M (door and corridor widths) and Approved Document K were not read.
- No Indian National Building Code figures were retrieved.
- No cited source for desk, bedside table, coffee table or TV unit sizes.
- Pascal's walk-through camera eye height was not found in the files checked.

## 5. Failure modes when an LLM or vision model reads a floor plan image

### Takeaway
Current vision models read the text on a drawing well (up to 0.95 accuracy) but are poor at geometry: area estimates from images are off by about 43% on average in one 2026 study, and even the best model counts doors and windows correctly on fewer than half of plans. The fixes that are documented are structural: have the model emit a structured plan, and let deterministic code do the geometry and report errors back.

### Cited Findings
- AECV-Bench (January 2026, 120 floor plans and 192 QA pairs): "OCR and text-centric document QA are strongest (up to 0.95 accuracy), spatial reasoning is moderate, and symbol-centric drawing understanding - especially reliable counting of doors and windows - remains unsolved (often 0.40-0.55 accuracy) with substantial proportional errors." — [arXiv 2601.04819](https://arxiv.org/abs/2601.04819)
- AECV-Bench counting error (MAPE): Gemini 3 Pro 16.0% mean (doors 15.0%, windows 20.4%); GPT-5.2 19.4% (doors 20.0%, windows 24.7%); Claude Opus 4.5 24.9% (doors 30.7%, windows 37.3%); Grok 4.1 Fast 28.4%. "Gemini 3 Pro is the strongest overall performer (0.51 mean accuracy; 16.0% mean MAPE)". — [arXiv 2601.04819](https://arxiv.org/pdf/2601.04819)
- AECV-Bench's conclusion: models "function well as document assistants but lack robust drawing literacy, motivating domain-specific representations and tool-augmented, human-in-the-loop workflows". — [arXiv 2601.04819](https://arxiv.org/abs/2601.04819)
- Aliyev and Barsi (published 2026-08-05) tested three open-source VLMs on zero-shot room area estimation from 100 colour-coded plans: "moderate predictive correlation (R2 ≈ 0.71), but substantial estimation errors (MAPE ≈ 43%), with noticeably larger errors for smaller rooms. A classical pixel counting baseline, using color segmentation, achieved MAPE = 5.68% at the room-instance level, and MAPE = 1.58% when evaluated at the floor plan level". Only two of the three models produced usable structured output. — [Periodica Polytechnica Civil Engineering 70(3)](https://doi.org/10.3311/PPci.44138)
- FloorplanQA gave 15 LLMs the plan as JSON (walls as segments, openings, objects, metres), not as an image, and still found large errors. Free-space area: Claude Sonnet 4 scored 0.2% on living rooms, GPT-5 47.0%; "Models often subtract each object's area separately instead of taking the union". Largest-box placement: models "ignore rotation or mishandle overlaps". Simple pairwise distance was 90 to 100% on synthetic rooms. — [FloorplanQA](https://arxiv.org/html/2507.07644v2)
- FloorplanQA: swapping object labels dropped one model's repositioning score from 60.5 to 40.0, which "suggests models partly rely on object names rather than geometry". JSON versus XML made little difference. The authors conclude "current LLMs lack sufficiently robust internal geometric representations for complex spatial inference" and recommend pairing LLMs with external geometric solvers. — [FloorplanQA](https://arxiv.org/html/2507.07644v2)
- A vendor test of ChatGPT (RoomSketcher, published 2026-01-13, updated 2026-07-30; the vendor sells a competing product) on a hand-drawn sketch: "The AI also tried to guess the top measurement based on the two wall measurements shown in the drawing", got it wrong and changed the whole shape; told to keep the outer walls, "the AI ignored that instruction and simply removed the bottom bathroom"; a window "disappeared, even though we never mentioned it in the prompt"; on retry "it got stuck and kept returning the same floor plan". — [RoomSketcher](https://www.roomsketcher.com/?p=22708)
- NoReGeo (January 2026): the best proprietary model reaches about 65% on geometric multiple-choice tasks against about 74.5% for humans (search summary only). — [arXiv 2601.10254](https://arxiv.org/pdf/2601.10254)
- ICML 2026 slides on spatial-constraint benchmarks: performance "roughly halves on real HSSD polygons, where centroid / shoelace errors creep in" (search summary only). — [ICML 2026 slides](https://icml.cc/media/icml-2026/Slides/62946.pdf)
- A 2026 ACL Findings paper fine-tunes an LLM to emit JSON floor plans with "reinforcement learning with verifiable rewards", noting existing approaches "do not support generating floor plans that respect numerical constraints" (search summary only). — [ACL Findings 2026](https://aclanthology.org/2026.findings-acl.1326/)
- ArchLang is designed around this weakness: "Your AI writes ArchLang; the compiler draws a precise, dimensioned plan and tells it what's wrong." Every error "carries a machine code and a `fix`". — [playground](https://playground.archlang.uk/), [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)
- ArchLang's documented agent loop: "compile → `validate --json` (fix its `next` first) → lint → repair; author in stages: `validate --stage rooms|walls|openings|fixtures` in turn"; "Fix topology from facts, not guesses"; use `describe --json` "to confirm intent without rendering an image". — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)

### Inferences
- The failures sort into four groups, each with a matching mitigation:
  1. Misread or invented dimensions. Mitigation: before any geometry, have the model transcribe every printed dimension and room label into a table (this is the OCR task models are good at), mark each value as "printed" or "inferred", and never let an inferred value pass unflagged.
  2. Lost proportions when a model estimates from pixels. Mitigation: never take lengths from the picture when printed dimensions exist; derive coordinates by adding up printed dimension chains, and use the picture only for topology (which room is next to which, which wall a door is on).
  3. Rooms that do not close, and dimension chains that disagree. Mitigation: shared corner nodes (a loop of node ids closes by construction) plus a check that parallel dimension chains sum to the same overall length.
  4. Wrong arithmetic on overlaps, rotation and unions. Mitigation: the model never computes areas or clearances; code does, and reports the numbers back.
- Staged authoring (rooms, then walls, then openings, then furniture, validating at each stage) limits how far an early error spreads. ArchLang documents this; it is a good shape for the build prompt.
- Overlaying the generated 2D plan on the source image at matched scale is a strong human check and a usable machine check for walls, but no cited source measures how well it works. Treat it as a proposal.

### Gaps
- No benchmark was found that isolates "reading printed dimensions off a floor-plan image and reproducing them" as its own task. AECV-Bench's OCR category is the nearest.
- No source was found on how reliably current frontier models (as of December 2026) produce a closed, dimensionally consistent plan from a single apartment image in one shot.
- The NoReGeo, ICML and ACL items were not opened; their numbers come from search summaries.

## 6. How can accuracy be verified automatically?

### Takeaway
Two layers are needed: geometric unit tests on the plan data (closure, areas against labels, openings inside walls, furniture inside rooms, no overlaps), and a render check that the orthographic top-down 3D view matches the 2D SVG at the same scale. The first layer has good precedents in ArchLang and Pascal; the second is a standard image-diff technique for which no floor-plan-specific source was found.

### Cited Findings
- ArchLang's validator has named checks an agent can copy: `W_DOOR_OFF_WALL` / `W_WINDOW_OFF_WALL` (opening not on a wall centre-line), `E_OPENING_NIB` (jamb too close to a meeting wall's face), `E_SILL_ABOVE_HEAD`, `E_OPENING_ABOVE_WALL`, `E_HEIGHT_RANGE`, `E_ROOM_POLY_SELF_INTERSECT`, `E_ROOM_POLY_DEGENERATE`, `W_ROOM_UNREACHABLE`, `W_NO_ENTRANCE`, `W_BEDROOM_NO_WINDOW`, `W_BATH_VIA_BEDROOM`, `W_SCALE_OVERFLOW`. — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)
- ArchLang's `describe --json` returns "semantic facts: rooms, areas, adjacency, what doors connect", including `net_area_m2`, `area_m2`, `access.rooms[].reachable`, room `bbox` and `adjacent`; `validate --strict` "fails on warnings too"; exit code 2 means a deterministic user-source error ("fix it, don't blindly retry"). — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)
- Pascal's core package keeps geometry tests beside the code: `wall-joins.test.ts`, `wall-opening.test.ts`, `door-clearance.test.ts`, `item-space.test.ts`, `zone-coverage.test.ts`, `wall-overlap.test.ts`, `wall-slab-overlap.test.ts`. — [packages/core](https://github.com/pascalorg/editor/tree/main/packages/core/src)
- Pascal computes the wall plan footprint in the core package and the 3D viewer consumes it; its UV pass is "Applied only to the render mesh; collision/floorplan geometry is untouched", and a plugin "ships node kinds (schema, 3D/2D rendering, placement tools, inspector parametrics)". — [wall-footprint.ts](https://github.com/pascalorg/editor/blob/main/packages/core/src/systems/wall/wall-footprint.ts), [wall-geometry.ts](https://github.com/pascalorg/editor/blob/main/packages/viewer/src/systems/wall/wall-geometry.ts), [README](https://github.com/pascalorg/editor/blob/main/README.md)
- A deterministic pixel-counting baseline measured room areas to MAPE 1.58% at plan level, far better than VLMs, which shows that pixel comparison is a sound way to check area. — [Aliyev and Barsi 2026](https://doi.org/10.3311/PPci.44138)
- pixelmatch 8.0.0: `pixelmatch(img1, img2, output, width, height[, options])` "Compares two images, writes the output diff and returns the number of mismatched pixels"; options include `threshold` (0 to 1) and `includeAA` (false by default, so anti-aliased pixels are ignored). — [pixelmatch README](https://github.com/mapbox/pixelmatch), [npm](https://www.npmjs.com/package/pixelmatch)
- three.js `OrthographicCamera(left, right, top, bottom, near, far)` takes the frustum planes directly, in world units. — [OrthographicCamera.js r187](https://github.com/mrdoob/three.js/blob/r187/src/cameras/OrthographicCamera.js)
- three.js r187 ships `SVGRenderer` and `PointerLockControls` as addons under `examples/jsm`. — [SVGRenderer.js](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/renderers/SVGRenderer.js), [PointerLockControls.js](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/controls/PointerLockControls.js)
- Versions of supporting tools: playwright 1.65.2, vitest 5.1.2, sharp 0.35.6, @resvg/resvg-js 2.6.2, @flatten-js/core 1.7.1, @turf/turf 7.5.1, polygon-clipping 0.15.7 (last published 2023-12), polyclip-ts 0.16.8 (2024-12), clipper2-wasm 0.4.0. — [playwright](https://www.npmjs.com/package/playwright), [vitest](https://www.npmjs.com/package/vitest), [sharp](https://www.npmjs.com/package/sharp), [@resvg/resvg-js](https://www.npmjs.com/package/@resvg/resvg-js), [@flatten-js/core](https://www.npmjs.com/package/@flatten-js/core), [@turf/turf](https://www.npmjs.com/package/@turf/turf), [polygon-clipping](https://www.npmjs.com/package/polygon-clipping), [polyclip-ts](https://www.npmjs.com/package/polyclip-ts), [clipper2-wasm](https://www.npmjs.com/package/clipper2-wasm)

### Inferences
- The strongest guarantee against 2D/3D drift is architectural, not a test: one pure function turns the plan JSON into derived geometry (mitred wall footprint polygons, opening intervals per wall, net room polygons, furniture footprint polygons), and both the SVG renderer and the three.js builder read only that derived object. Then the 3D walls are literally the 2D wall polygons extruded. Pascal's layout (footprint in core, extrusion in viewer) is the precedent.
- Unit tests on the plan data, in the order an agent should run them:
  1. Schema: every id reference resolves; units are metres; no NaN; no zero-length wall.
  2. Graph: no two nodes closer than 1 mm; every wall is node to node; no two walls cross except at a shared node; every node has at least two walls unless it is a declared free end.
  3. Rooms close: each `loop` follows existing walls edge by edge, is a simple polygon, and is counter-clockwise (positive shoelace area).
  4. Coverage: the centre-line areas of all rooms sum to the area of the outer envelope (48.00 m² in the example). This catches a missing or overlapping room.
  5. Areas and clear dimensions match labels: derived net area and bounding clear dimensions equal `expect` within a tolerance (for example 0.02 m on lengths, 1% on areas).
  6. Dimension chains: along each axis, the clear widths plus wall thicknesses sum to the overall external dimension.
  7. Openings: `offset ± width/2` lies inside the wall's clear span (between the faces of the walls at each end) with a minimum nib; `sill + height` is no higher than the wall; openings on one wall do not overlap; every door joins two rooms or a room and the outside; every room is reachable from the entrance.
  8. Furniture: each rotated footprint lies inside its room's net polygon; no two footprints overlap; no footprint lies in a door's swing area or blocks a door opening; height is below the ceiling.
  9. Sanity ranges from section 4.
- Render check: with Playwright, load the app, set an `OrthographicCamera` looking straight down with frustum equal to the plan bounding box plus a margin, render walls in flat black on white with lighting and shadows off, and take a screenshot at a known pixels-per-metre (for example 100 px/m). Rasterise the 2D SVG wall layer at the same pixels-per-metre and compare with pixelmatch. Because both come from the same polygons, the expected difference is only anti-aliasing at edges; a threshold such as under 0.5% of pixels different is a reasonable gate. Cut the 3D view with a clipping plane at about 1.2 m if door and window gaps should show the same as in the 2D plan (lintels above doors otherwise make walls look continuous from above).
- A cheaper, exact check that needs no browser: after building the three.js meshes, read each wall mesh's vertices, project them onto the ground plane, and assert that their 2D hull equals the wall's footprint polygon, and that the scene bounding box equals the plan's outer dimensions and wall height to within 1 mm. This verifies scale directly in numbers.
- Source-image overlay: if the input was an image, render the 2D SVG at the image's pixels-per-metre (found from one known dimension) and show it semi-transparent over the image. An automatic score is possible (intersection-over-union between the SVG wall mask and a thresholded dark-pixel mask of the image), but text, furniture symbols and hatching in the source will lower it, so use it as a warning, not a gate.

### Gaps
- No published source was found describing the orthographic-render-versus-SVG pixel check for floor plans; the procedure above is an engineering proposal.
- Whether headless Chromium under Playwright renders WebGPU reliably in CI was not checked. A WebGL fallback for the test run may be needed.
- The test file contents in Pascal were not read; only their names were seen.
- ArchLang's full diagnostics list (the `errors` section of its bundled context) was not read; only codes appearing in the one-page spec are listed.

## 7. Extracting structure from an image of a real plan: state of the art in late 2026

### Takeaway
Research systems now turn raster plans straight into structured vectors (FloorplanVLM reports 92.52% external-wall IoU on its own benchmark), but general-purpose vision LLMs remain unreliable for geometry and counting, and no source found gives real-world scale accuracy. For a single known apartment, human-checked transcription into a structured plan plus validation is still the dependable route.

### Cited Findings
- FloorplanVLM (2026-02-06) "reformulates floorplan vectorization as an image-conditioned sequence modeling task" and "directly outputs structured JSON sequences representing the global topology", handling "slanted walls and curved arcs". Trained on Floorplan-2M and Floorplan-HQ-300K with supervised fine-tuning then GRPO; reports "92.52% external-wall IoU" on its open-sourced FPBench-2K. — [arXiv 2602.06507](https://arxiv.org/abs/2602.06507)
- SALI-FP (2026-09-22) is "an evidence-gated multimodal pipeline that converts a plan into reviewable semantic maps, objects, vectors, and relation records while constraining local revisions by image evidence"; in "a full production audit of 11,534 heterogeneous plans" it "produced structured outputs for every plan, including 752,510 valid polygon-bearing objects". It is framed as a workflow "for reviewed CAD/BIM preparation". — [arXiv 2609.25615](https://arxiv.org/abs/2609.25615)
- MitUNet (2025-12-02, revised 2026) is a Mix-Transformer encoder with U-Net decoder for wall segmentation, motivated by "existing methods often struggle with detecting thin structures and maintaining geometric precision"; evaluated on CubiCasa5k and a regional dataset; code is public. — [arXiv 2512.02413](https://arxiv.org/abs/2512.02413), [code](https://github.com/aliasstudio/mitunet)
- CubiCasa5K (2019) remains the standard public dataset: 5,000 plans, over 80 categories, polygon annotations, with a multi-task CNN baseline. Licence is CC BY-NC 4.0 (non-commercial). — [arXiv 1904.01920](https://arxiv.org/abs/1904.01920), [LICENSE](https://github.com/CubiCasa/CubiCasa5k/blob/master/LICENSE)
- A Roboflow Universe model trained on CubiCasa5k offers a detection API for doors, windows and walls (search summary only; the page returned HTTP 403 when fetched). — [Roboflow Universe: cubicasa5k-2](https://universe.roboflow.com/floorplan-recognition/cubicasa5k-2-qpmsa)
- Frontier general-purpose models on floor-plan counting: best mean exact-match accuracy 0.51 (Gemini 3 Pro), then 0.49 (GPT-5.2); doors and windows are the weakest fields. — [AECV-Bench](https://arxiv.org/pdf/2601.04819)
- Open-source VLMs on room area from an image: MAPE about 43%, against 5.68% for classical pixel counting. — [Aliyev and Barsi 2026](https://doi.org/10.3311/PPci.44138)
- CubiCasa (the commercial phone-scan product) is reported to claim 95 to 97% average floor-plan accuracy, while a real-estate firm's own comparison found its plans "averaged 11.48% smaller than our professionally drafted plans", attributing this to tools that "must assume standard wall thickness rather than measuring it" (search summary only; both are secondary, and they concern scanned plans, not image recognition). — [open-homes.com](https://www.open-homes.com/faqs/are-cubicasa-or-matterport-floor-plans-accurate/), [ARMLS](https://armls.com/how-accurate-are-cubicasa-floorplan-scans)
- Planner 5D advertises an API that turns a floor-plan image or PDF into an editable project (search summary only; the recognition page returned HTTP 404 when fetched). — [Planner 5D public API](https://planner5d.com/reference/public-api)
- A 2024 multi-unit reconstruction paper reports beating CubiCasa5K and DFPR baselines on the CubiCasa dataset by pixel-wise recall, F1 and IoU (search summary only). — [arXiv 2408.01526](https://arxiv.org/html/2408.01526v1)

### Inferences
- The reported metrics (IoU, pixel F1, counting accuracy) measure shape overlap and detection, not metric scale. A raster plan has no scale until one printed dimension or a scale bar is read, so every image pipeline needs a separate calibration step, and wall thickness in pixels is the least reliable quantity (a 100 mm wall may be 3 to 6 pixels wide).
- Reliability picture for the build prompt: text and dimension reading by a vision LLM is fairly dependable; topology (which rooms touch, where doors are) is moderately dependable and needs review; lengths and areas taken from pixels by a vision LLM are not dependable. Specialist vectorisers do better on shape but are research code with their own benchmarks, and their licences and weights availability were not checked.
- A practical image path for one apartment: (1) vision LLM transcribes all printed dimensions and labels; (2) a human or the model writes the node/wall JSON from dimension chains; (3) validation from section 6; (4) overlay on the image for a visual check. A specialist model is worth adding only if many plans must be processed.
- CubiCasa5k's non-commercial licence matters if a model trained on it is used in a product.

### Gaps
- RasterScan: no reliable, citable information on its API, output format or accuracy was found.
- No independent, like-for-like comparison of CubiCasa, RasterScan, Planner 5D recognition, Roboflow models and FloorplanVLM exists in the sources found.
- Whether FloorplanVLM's weights and code are released (only its benchmark FPBench-2K is stated as open-sourced) was not confirmed.
- SIM 2.0 (SIGSPATIAL '26, VLM-based semantic normalisation plus graph-based wall skeleton extraction) appeared in search but its page and numbers were not located.
- No source reports metric accuracy (millimetres or percent error on real dimensions) for any image-to-vector system; all reported figures are overlap or detection scores.
- Results for the very newest general-purpose models (released after the AECV-Bench test set of January 2026) were not found.
