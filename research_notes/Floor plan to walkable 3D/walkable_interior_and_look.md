# Walkable apartment interior in the browser (Three.js / React Three Fiber): controls, collision, scroll handoff, look, performance

Research date: 2026-12-07. Versions were read from the npm registry on that date. API names were checked against fetched docs, source files or the published package on unpkg; anything not checked is marked "not verified".

How to read the source labels:
- "search snippet" means the claim came from a search-result summary and the page itself was not opened. Treat it as weaker.
- three.js example and addon sources were read from the `dev` branch on GitHub, which can be slightly ahead of the published r187.

## 1. First-person controls: which library, which defaults, pointer-lock UX

### Takeaway
For a flat, single-storey apartment the least risky setup is the three.js `PointerLockControls` addon for mouse look only, plus a small hand-written movement loop (velocity, exponential damping, clamped delta). The pmndrs character controllers (ecctrl v2, BVHEcctrl, viverse) are built for games with jumping, slopes and physics and add dependencies an apartment does not need. Numeric defaults that the sources support: eye height about 1.6 m, walk about 1.4 m/s (human range 1.10 to 1.65), mouse sensitivity 0.002 rad per pixel, vertical FOV 70 to 75, near plane 0.1 or lower.

### Cited Findings

#### Versions checked (npm registry, 2026-12-07)

| Package | Latest | Published | Notes |
|---|---|---|---|
| `three` | 0.187.0 (r187) | 2026-10-30 | MIT. [registry](https://registry.npmjs.org/three) |
| `@react-three/fiber` | 9.8.2 | 2026-10-14 | Peers: `react >=19 <19.4`, `three >=0.156`. v10 is in beta (`10.0.0-beta.1`). [registry](https://registry.npmjs.org/@react-three%2Ffiber) |
| `@react-three/drei` | 10.7.9 | 2026-09-25 | Peers: `react ^19`, `@react-three/fiber ^9`, `three >=0.159`. v11 is alpha. [registry](https://registry.npmjs.org/@react-three%2Fdrei) |
| `react` | 19.3.1 | 2026-10-14 | [registry](https://registry.npmjs.org/react) |
| `ecctrl` | 2.0.2 | 2026-09-06 | Peers: `three >=0.184`, `@react-three/rapier >=2.2.0`, `@react-three/drei >=10.7`, `leva >=0.10.1`, `react >=19.2.7`. [registry](https://registry.npmjs.org/ecctrl) |
| `bvhecctrl` | 0.0.18 | 2025-08-14 | Peers: `three >=0.177`, `react >=19.1`. [registry](https://registry.npmjs.org/bvhecctrl) |
| `three-mesh-bvh` | 0.10.0 | 2026-11-24 | Peer: `three >=0.159`. [registry](https://registry.npmjs.org/three-mesh-bvh) |
| `@dimforge/rapier3d` / `-compat` | 0.21.0 | 2026-09-25 | Apache-2.0. [registry](https://registry.npmjs.org/@dimforge%2Frapier3d) |
| `@react-three/rapier` | 2.2.0 | 2025-11-03 | Pins `@dimforge/rapier3d-compat` 0.19.2, two minor versions behind upstream. [registry](https://registry.npmjs.org/@react-three%2Frapier), [package.json](https://unpkg.com/@react-three/rapier@2.2.0/package.json) |
| `camera-controls` | 3.1.2 | 2025-11-17 | Peer: `three >=0.126.1`. [registry](https://registry.npmjs.org/camera-controls) |
| `three-stdlib` | 2.36.1 | 2025-11-10 | drei's controls come from here. [registry](https://registry.npmjs.org/three-stdlib) |
| `postprocessing` | 6.39.6 | 2026-11-01 | Zlib. Peer: `three >=0.168.0 <0.188.0`. v7 is beta. [registry](https://registry.npmjs.org/postprocessing) |
| `@react-three/postprocessing` | 3.2.2 | 2026-10-21 | Peers: `postprocessing ^6.36.0`, `@react-three/fiber >=9.7.0`. [registry](https://registry.npmjs.org/@react-three%2Fpostprocessing) |
| `n8ao` | 2.1.1 | 2026-12-05 | Peers: `three >=0.137`, `postprocessing >=6.30.0`. [registry](https://registry.npmjs.org/n8ao) |
| `@react-three/lightmap` | 0.0.8 | 2022-01-22 | Not published since 2022. [registry](https://registry.npmjs.org/@react-three%2Flightmap) |
| `three-gpu-pathtracer` | 0.0.30 | 2026-12-03 | Peers: `three >=0.187.0`, `three-mesh-bvh >=0.10.0`. [registry](https://registry.npmjs.org/three-gpu-pathtracer) |
| `nipplejs` | 1.0.4 | 2026-05-26 | MIT. [registry](https://registry.npmjs.org/nipplejs) |
| `lenis` | 1.3.30 | 2026-12-01 | MIT. [registry](https://registry.npmjs.org/lenis) |
| `gsap` | 3.15.1 | 2026-11-04 | Licence field: "Standard 'no charge' license" (not an open-source licence). [registry](https://registry.npmjs.org/gsap) |
| `stats-gl` | 4.2.3 | 2026-07-10 | [registry](https://registry.npmjs.org/stats-gl) |
| `r3f-perf` | 7.2.3 | 2024-11-08 | Peers say `@react-three/fiber >=8`; not published since 2024. [registry](https://registry.npmjs.org/r3f-perf) |
| `detect-gpu` | 5.0.70 | 2025-02-23 | [registry](https://registry.npmjs.org/detect-gpu) |
| `@gltf-transform/cli` | 4.5.1 | 2026-09-28 | [registry](https://registry.npmjs.org/@gltf-transform%2Fcli) |
| `ktx2-encoder` | 0.6.0 | 2026-07-19 | [registry](https://registry.npmjs.org/ktx2-encoder) |
| `leva` | 0.10.1 | 2025-10-31 | [registry](https://registry.npmjs.org/leva) |
| `zustand` | 5.1.0 | 2026-11-06 | [registry](https://registry.npmjs.org/zustand) |
| `realism-effects` | 1.1.2 | 2023-05-12 | Not published since 2023. [registry](https://registry.npmjs.org/realism-effects) |
| `@react-three/offscreen` | 0.0.8 | 2023-05-11 | Not published since 2023. [registry](https://registry.npmjs.org/@react-three%2Foffscreen) |

- The three.js migration guide already has a "187 → 188" section at the top, so r188 is in development while 0.187.0 is the published release. — [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide); [registry](https://registry.npmjs.org/three)

#### Deprecated or changed three.js APIs that an agent is likely to reach for

- `PCFSoftShadowMap` with `WebGLRenderer` was deprecated in r182 ("Use `PCFShadowMap`", which is now soft). — [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- In the published r187 build, setting `PCFSoftShadowMap` logs "WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead." — [three@0.187.0 build](https://unpkg.com/three@0.187.0/build/three.module.js)
- The r187 `WebGLRenderer` docs list only `BasicShadowMap | PCFShadowMap | VSMShadowMap` as shadow map types, default `PCFShadowMap`. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)
- "`Clock` has been deprecated. Please use `Timer` instead." (r183). `Timer` moved into core in r179 and, since r174, needs `timer.connect( document )` to use the Page Visibility API. — [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- "`Controls.connect()` requires a DOM element now" (r175). — [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- `PointerLockControls.getObject()` does not exist in the current source; use `controls.object`. — [PointerLockControls.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/controls/PointerLockControls.js)
- "`FirstPersonControls` has a new interaction model and improved mobile support" (r184). — [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- `KTX2Loader.detectSupportAsync()` is deprecated (r181); use `detectSupport()`. — [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide); [KTX2Loader docs](https://threejs.org/docs/pages/KTX2Loader.html.md)
- The `length` parameter of `CapsuleGeometry` was renamed to `height` (r176). — [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- WebGL 1 is not supported since r163. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)
- Coming in r188 (not yet published): "`AmbientLight` and `HemisphereLight` now also add specular reflections", standard and physical materials use multi-bounce AO, and "`LightProbe` has been deprecated and no longer contributes to lighting." — [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- These addon files exist in three 0.187.0 under `examples/jsm/` (HTTP 200 on unpkg): `math/Octree.js`, `math/Capsule.js`, `controls/PointerLockControls.js`, `controls/FirstPersonControls.js`, `environments/RoomEnvironment.js`, `postprocessing/GTAOPass.js`, `postprocessing/OutputPass.js`, `misc/ProgressiveLightMap.js`, `geometries/RoundedBoxGeometry.js`, `lights/RectAreaLightUniformsLib.js`, `helpers/RectAreaLightHelper.js`, `utils/BufferGeometryUtils.js`, `objects/Reflector.js`, `csm/CSM.js`, `loaders/KTX2Loader.js`. — [unpkg three@0.187.0](https://unpkg.com/three@0.187.0/examples/jsm/)

#### PointerLockControls (three.js addon)

- Constructor is `PointerLockControls( camera, domElement = null )`; with `null` no listeners attach until `connect()` is called. — [PointerLockControls.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/controls/PointerLockControls.js)
- Properties: `isLocked` (false), `minPolarAngle` (0), `maxPolarAngle` (`Math.PI`), `pointerSpeed` (1.0). — [PointerLockControls.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/controls/PointerLockControls.js)
- Methods: `lock( unadjustedMovement = false )`, `unlock()`, `moveForward( distance )`, `moveRight( distance )` (both move on the xz-plane), `getDirection( v )`, `connect( element )`, `disconnect()`, `dispose()`. — [PointerLockControls.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/controls/PointerLockControls.js)
- Events: `change`, `lock`, `unlock`. — [PointerLockControls.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/controls/PointerLockControls.js)
- Look math: an `Euler` in `'YXZ'` order, sensitivity constant `_MOUSE_SENSITIVITY = 0.002` multiplied by `pointerSpeed`, pitch clamped to `[PI/2 - maxPolarAngle, PI/2 - minPolarAngle]`. — [PointerLockControls.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/controls/PointerLockControls.js)
- A `pointerlockerror` only calls `console.error( 'THREE.PointerLockControls: Unable to use Pointer Lock API' )`; it dispatches no event and changes no state, so the app must listen for the DOM event itself. — [PointerLockControls.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/controls/PointerLockControls.js)
- It only handles look. It has no collision and no key handling; the official example adds its own key listeners and velocity integration. — [misc_controls_pointerlock.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/misc_controls_pointerlock.html)

#### drei `PointerLockControls` (React Three Fiber)

- drei's component wraps the class from `three-stdlib`, not `three/addons`: `import { PointerLockControls as PointerLockControlsImpl } from 'three-stdlib'`. — [drei source](https://raw.githubusercontent.com/pmndrs/drei/master/src/core/PointerLockControls.tsx)
- Props: `domElement`, `selector`, `enabled`, `camera`, `onChange`, `onLock`, `onUnlock`, `makeDefault`. — [drei source](https://raw.githubusercontent.com/pmndrs/drei/master/src/core/PointerLockControls.tsx)
- `selector` picks the elements whose click locks the pointer; with no selector the click listener is put on `document`, so any click anywhere locks. — [drei source](https://raw.githubusercontent.com/pmndrs/drei/master/src/core/PointerLockControls.tsx)
- The click-to-lock listeners are in an effect that depends on `selector`, not on `enabled`, so `enabled={false}` does not stop a click from locking. — [drei source](https://raw.githubusercontent.com/pmndrs/drei/master/src/core/PointerLockControls.tsx)
- It calls `invalidate()` on every change, so it works with `frameloop="demand"`. — [drei source](https://raw.githubusercontent.com/pmndrs/drei/master/src/core/PointerLockControls.tsx)

#### camera-controls

- Smooth, interruptible transitions: `setLookAt( positionX, positionY, positionZ, targetX, targetY, targetZ, enableTransition )`, `lerpLookAt(...)`, `moveTo( x, y, z, enableTransition )`, `forward( distance, enableTransition )`, `truck( x, y, enableTransition )`. — [camera-controls README](https://github.com/yomotsu/camera-controls)
- Defaults: `smoothTime` 0.25, `draggingSmoothTime` 0.125, `minDistance` `Number.EPSILON`, `maxDistance` `Infinity`, `azimuthRotateSpeed` and `polarRotateSpeed` 1.0, `restThreshold` 0.0025. — [camera-controls README](https://github.com/yomotsu/camera-controls)
- `update( delta )` must be called every tick and returns `true` when a re-render is needed. — [camera-controls README](https://github.com/yomotsu/camera-controls)
- It has built-in camera collision: `colliderMeshes` (default `[]`); "the collision test casts four raycasters from the camera's near-plane corners" and may reduce performance. — [camera-controls README](https://github.com/yomotsu/camera-controls)
- Events: `controlstart`, `control`, `controlend`, `transitionstart`, `update`, `wake`, `rest`, `sleep`. `rest` is recommended over `sleep` for UI updates. — [camera-controls README](https://github.com/yomotsu/camera-controls)
- The README lists a "first-person" example and a "pointer lock" example, but the fetched page did not show their code or any `lockPointer` API. — [camera-controls README](https://github.com/yomotsu/camera-controls)

#### ecctrl v2 (pmndrs)

- Described as "Physics-driven character, vehicle, drone, and custom-gravity controllers for React Three Fiber and Rapier." — [ecctrl repo](https://github.com/pmndrs/ecctrl)
- The component is `Ecctrl` and extends Rapier `RigidBodyProps`. Defaults: `capsuleHalfHeight` 0.3, `capsuleRadius` 0.3, `maxWalkVel` 2, `maxRunVel` 5, `accDeltaTime` 0.2, `decDeltaTime` 0.2, `jumpVel` 5, `floatHeight` 0.2, `springK` 80, `dampingC` 6, `autoBalance` true, `slopeMaxAngle` `Math.PI / 2.5`, `groundDetection` `"shapeCast"`. — [ecctrl API reference](https://raw.githubusercontent.com/pmndrs/ecctrl/main/docs/api-reference.md)
- Sub-path exports in 2.0.2: `.`, `./vehicle`, `./input`, `./animation`, `./gravity`, `./camera`, `./time`, `./curves`, `./leva`, `./utils`, `./all`. — [ecctrl package.json](https://unpkg.com/ecctrl@2.0.2/package.json)
- Touch input: `Joystick` (`joystickMaxRadius` 50 px, output about `[-1, 1]`) and `VirtualButton` from `ecctrl/input`, plus `useJoystickStore` and `useButtonStore`. — [ecctrl API reference](https://raw.githubusercontent.com/pmndrs/ecctrl/main/docs/api-reference.md)
- The only camera helper is `EcctrlCameraControls` from `ecctrl/camera`, which extends drei `CameraControls`; "It does not automatically follow a character by itself." No first-person mode is documented in the v2 README or API reference. — [ecctrl README 2.0.2](https://unpkg.com/ecctrl@2.0.2/README.md); [ecctrl API reference](https://raw.githubusercontent.com/pmndrs/ecctrl/main/docs/api-reference.md)

#### BVHEcctrl (pmndrs)

- A character controller for React Three Fiber that needs no physics engine and uses `three-mesh-bvh` for collision. Components: `BVHEcctrl`, `StaticCollider`, `KinematicCollider`, `InstancedStaticCollider`. — [BVHEcctrl repo](https://github.com/pmndrs/BVHEcctrl)
- Defaults: `colliderCapsuleArgs` `[0.3, 0.6, 4, 8]`, `maxWalkSpeed` 3, `maxRunSpeed` 5, `acceleration` 30, `deceleration` 20, `gravity` 9.81, `floatHeight` 0.2, `jumpVel` 5, `delay` 1.5 s. — [BVHEcctrl repo](https://github.com/pmndrs/BVHEcctrl)
- It has a `Joystick` and `VirtualButton` for touch, says any camera system can be used and names `PointerLockControls` as an option. — [BVHEcctrl repo](https://github.com/pmndrs/BVHEcctrl)

#### @react-three/viverse (pmndrs)

- First person is set up with `SimpleCharacter` using `model={false}`, `cameraBehavior={FirstPersonCharacterCameraBehavior}` and `actionBindings={[KeyboardLocomotionActionBindings, PointerLockRotateZoomActionBindings]}`; static geometry is wrapped in `BvhPhysicsBody`; the `Canvas` gets `touchAction: 'none'`. — [viverse first-person tutorial](https://pmndrs.github.io/viverse/tutorials/first-person)

#### Numeric defaults seen in working code and reference data

| Setting | Value | Where |
|---|---|---|
| Camera | FOV 70, near 0.1, far 1000, `camera.rotation.order = 'YXZ'` | [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html) |
| Camera | FOV 75, near 1, far 1000 (scene is not metre-scaled; eye at y = 10) | [misc_controls_pointerlock.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/misc_controls_pointerlock.html) |
| Mouse look | `camera.rotation.y -= event.movementX / 500` (0.002 rad/px) | [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html) |
| Mouse look | `0.002 * pointerSpeed` rad/px | [PointerLockControls.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/controls/PointerLockControls.js) |
| Damping | `damping = Math.exp( - 4 * deltaTime ) - 1`, applied as `velocity.addScaledVector( velocity, damping )` | [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html) |
| Acceleration | `speedDelta = deltaTime * ( playerOnFloor ? 25 : 8 )` | [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html) |
| Damping | `velocity.x -= velocity.x * 10.0 * delta`, input `400.0 * delta` (non-metre scale) | [misc_controls_pointerlock.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/misc_controls_pointerlock.html) |
| Delta clamp | `Math.min( 0.05, timer.getDelta() ) / STEPS_PER_FRAME` with `STEPS_PER_FRAME = 5` | [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html) |
| Delta clamp | `Math.min( clock.getDelta(), 0.1 )`, then 5 physics sub-steps | [characterMovement.js](https://raw.githubusercontent.com/gkjohnson/three-mesh-bvh/master/example/characterMovement.js) |
| Diagonal speed | `direction.normalize()` so diagonals are not faster | [misc_controls_pointerlock.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/misc_controls_pointerlock.html) |
| Human walking speed | "typically falling between 1.10 metres per second ... and 1.65 metres per second" | [Wikipedia: Preferred walking speed](https://en.wikipedia.org/wiki/Preferred_walking_speed) |
| Controller walk / run | ecctrl 2 and 5; BVHEcctrl 3 and 5 | [ecctrl API](https://raw.githubusercontent.com/pmndrs/ecctrl/main/docs/api-reference.md); [BVHEcctrl](https://github.com/pmndrs/BVHEcctrl) |
| Eye height | Lumion's "Set eye level" puts the camera 1.60 m above the model (search snippet) | [Lumion support](https://support.lumion.com/knowledge-base/api/v2/help_center/en-us/articles/360003476093.json) |
| Player capsule | radius 0.35, segment y 0.35 to 1.0 | [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html) |

- A reviewer of an interior tour demo found the movement too fast and pointed out that some users are motion sensitive; the author's reduced-motion handling halves walking speed and skips camera transitions. — [three.js forum: interior virtual tour](https://discourse.threejs.org/t/interior-virtual-tour-demo-with-bananas/80292)

#### Pointer-lock UX

- The official pattern is a full-screen `#blocker` overlay (`rgba(0,0,0,0.5)`) with an `#instructions` block ("Click to play" plus the key list). Clicking it calls `controls.lock()`; the `lock` event hides the overlay and `unlock` shows it again. — [misc_controls_pointerlock.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/misc_controls_pointerlock.html)
- Keys in that example are read from `event.code`: `KeyW`/`ArrowUp`, `KeyA`/`ArrowLeft`, `KeyS`/`ArrowDown`, `KeyD`/`ArrowRight`, and movement only integrates while `controls.isLocked === true`. — [misc_controls_pointerlock.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/misc_controls_pointerlock.html)
- `requestPointerLock()` needs a user gesture: if the user exited with the default unlock gesture or the document never had a lock, "an event generated as a result of an engagement gesture must be received by the document before `requestPointerLock` will succeed." — [MDN Pointer Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API)
- `requestPointerLock({ unadjustedMovement: true })` turns off OS mouse acceleration; unsupported platforms reject with `NotSupportedError`, and MDN's recommended fallback is to call `requestPointerLock()` again without the option. — [MDN Pointer Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API)
- State is tracked with `pointerlockchange` and `pointerlockerror` on `document` and `document.pointerLockElement`. Esc exits the lock and fires `pointerlockchange`. — [MDN Pointer Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API)
- The spec says a lock exited from code can be re-entered at once, but if the user pressed the default exit key "immediate re-entry MUST fail" (search snippet). — [W3C Pointer Lock 2.0](https://www.w3.org/TR/pointerlock-2/)
- Developers report Chrome needs roughly 1 to 2 seconds after Esc before a new lock works, and a three.js forum answer says there is no way to avoid the error (search snippets; no official Chrome figure found). — [three.js forum 33017](https://discourse.threejs.org/t/how-to-avoid-pointerlockcontrols-error/33017); [three.js forum 18321](https://discourse.threejs.org/t/three-pointerlockcontrols-unable-to-use-pointer-lock-api/18321)
- Sandboxed iframes block pointer lock unless they carry `sandbox="allow-pointer-lock"`. — [MDN Pointer Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API)

### Inferences
- Use the three.js addon class directly (or a 30-line equivalent) for look, and write movement by hand. Reason: drei's wrapper is tied to `three-stdlib` (last published 2025-11) and its click-to-lock listener ignores `enabled`, which gets in the way when the same page also has a scroll mode. If drei's wrapper is used, always pass `selector` pointing at the "Walk inside" button.
- Sensible apartment defaults, derived from the table above: eye height 1.6 m; walk 1.4 m/s (allow 1.1 to 2.0), optional Shift "brisk" 2.5 to 3.0 m/s; velocity damping `exp(-k·dt)` with k between 4 and 10 so stopping takes about 0.2 s (this matches ecctrl's `accDeltaTime`/`decDeltaTime` 0.2); mouse 0.002 rad/px with a user slider scaling 0.5 to 2; pitch clamped a few degrees short of straight up/down via `minPolarAngle`/`maxPolarAngle`; vertical FOV 70 on landscape screens; delta clamped to 0.05 s.
- Game controllers default to 2 to 3 m/s walk and 5 m/s run. Combined with the "too fast" feedback on the interior tour, an apartment should sit at the low end.
- No jump, no gravity and no physics are needed for a single flat floor: hold `camera.position.y` at eye height.
- Head-bob should be off by default: no source recommends it for interiors and the motion-sensitivity feedback argues against it. If added, gate it on `prefers-reduced-motion`.
- After Esc, show the overlay again and re-lock only on a fresh click; catch the promise rejection and retry without `unadjustedMovement`. Disable the "resume" button for about 1.5 s to hide the Chrome re-lock delay.
- ecctrl v2 is a poor fit: it is a dynamic rigid body floating on a spring with auto-balance, needs Rapier (WASM) and documents no first-person camera. BVHEcctrl is closer but has not been published since 2025-08 and still needs a separate camera.

### Gaps
- No authoritative source was found for an "ideal" interior FOV; only example values (70, 75) were found. three.js `PerspectiveCamera.fov` being the vertical angle was not re-verified in this session.
- R3F's default camera (FOV, near, far), default `dpr` and default shadow type in 9.8.2 could not be read from the published bundle; verify before relying on defaults, especially since `PCFSoftShadowMap` is gone in r187.
- Whether `three-stdlib` 2.36.1's `PointerLockControls` has `pointerSpeed` and `lock( unadjustedMovement )` like the upstream class was not checked.
- ecctrl v1 names (for example a first-person mode, camera collision props, an `EcctrlJoystick` component) do not appear in the v2 docs; the v1 to v2 changelog was not read.
- The version and maintenance status of `@react-three/viverse` were not checked.
- No source was found on head-bob for architectural walkthroughs.

## 2. Collision: three-mesh-bvh vs Rapier vs 2D wall segments vs Octree/Capsule

### Takeaway
For an apartment generated from plan data, 2D collision (a circle of radius about 0.3 m against the plan's wall segments, doors being gaps) is the simplest and has no dependency; no fetched source implements exactly this, so it is a reasoned recommendation, with three-mesh-bvh capsule collision against the merged wall mesh as the proven fallback when furniture or stairs must collide. Seeing through walls is prevented by keeping the collision radius larger than the distance from the eye to the near-plane corners (radius 0.3 m with near 0.05 to 0.1 m is enough).

### Cited Findings

#### three-mesh-bvh "characterMovement" example

- Params: `gravity: -30`, `playerSpeed: 10`, `physicsSteps: 5`, `firstPerson: false`. — [characterMovement.js](https://raw.githubusercontent.com/gkjohnson/three-mesh-bvh/master/example/characterMovement.js)
- Player: `RoundedBoxGeometry(1.0, 2.0, 1.0, 10, 0.5)`; `capsuleInfo.radius = 0.5`; `capsuleInfo.segment = Line3((0,0,0), (0,-1,0))`. — [characterMovement.js](https://raw.githubusercontent.com/gkjohnson/three-mesh-bvh/master/example/characterMovement.js)
- Collider: environment meshes are transformed to world space, merged with `BufferGeometryUtils.mergeGeometries`, and given `geometry.boundsTree = new MeshBVH(geometry)`; a scene-level `ObjectBVH` is also built. — [characterMovement.js](https://raw.githubusercontent.com/gkjohnson/three-mesh-bvh/master/example/characterMovement.js)
- Algorithm per sub-step: move by velocity and input; build a box around the capsule segment padded by the radius; `shapecast` with `intersectsBounds` and `intersectsTriangle`; for each triangle call `closestPointToSegment`; if `distance < radius`, push both segment ends out by `radius - distance` along the separating direction; then remove the velocity component along the collision normal. — [characterMovement.js](https://raw.githubusercontent.com/gkjohnson/three-mesh-bvh/master/example/characterMovement.js)
- Frame delta is clamped to 0.1 s and split into `physicsSteps` sub-steps. — [characterMovement.js](https://raw.githubusercontent.com/gkjohnson/three-mesh-bvh/master/example/characterMovement.js)
- Its "first person" toggle only collapses the orbit distance (`minDistance = maxDistance = 1e-4`); the code has a TODO saying camera collision is not handled. — [characterMovement.js](https://raw.githubusercontent.com/gkjohnson/three-mesh-bvh/master/example/characterMovement.js)
- three-mesh-bvh 0.10.0 exports include `MeshBVH`, `ObjectBVH`, `StaticGeometryGenerator`, `ExtendedTriangle`, `BVHHelper`, `SkinnedMeshBVH`. — [three-mesh-bvh src/index.js](https://unpkg.com/three-mesh-bvh@0.10.0/src/index.js)

#### three.js Octree + Capsule ("games_fps" example)

- Imports: `Octree` from `three/addons/math/Octree.js`, `Capsule` from `three/addons/math/Capsule.js`, `OctreeHelper` from `three/addons/helpers/OctreeHelper.js`. — [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html)
- The world octree is built with `worldOctree.fromGraphNode( gltf.scene )`. — [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html)
- Collision: `const result = worldOctree.capsuleIntersect( playerCollider )`; on a hit, `playerOnFloor = result.normal.y >= 0.15`, the velocity component into the surface is removed, and the capsule is translated by `result.normal.multiplyScalar( result.depth )`. — [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html)
- Constants: `GRAVITY = 30`, `STEPS_PER_FRAME = 5`, jump velocity 15. — [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html)

#### Rapier kinematic character controller

- Created with `world.createCharacterController(offset)`; the offset is a small gap kept between the character and the environment, the example uses `0.01`, and it is "not recommended to change the offset after the creation of the character controller". — [Rapier character controller docs](https://rapier.rs/docs/user_guides/javascript/character_controller/)
- Per frame: `characterController.computeColliderMovement(collider, desiredTranslation)`, then `characterController.computedMovement()`, applied with `rigidBody.setNextKinematicTranslation` for position-based kinematic bodies. — [Rapier character controller docs](https://rapier.rs/docs/user_guides/javascript/character_controller/)
- Options: `setUp`, `setMaxSlopeClimbAngle(45 * Math.PI / 180)`, `setMinSlopeSlideAngle(30 * Math.PI / 180)`, `enableAutostep(0.5, 0.2, true)`, `enableSnapToGround(0.5)`, `setApplyImpulsesToDynamicBodies(true)`; collisions via `numComputedCollisions()` and `computedCollision(i)`. — [Rapier character controller docs](https://rapier.rs/docs/user_guides/javascript/character_controller/)
- Limits: it does not apply gravity (add a downward component yourself) and "does not support rotational movement. It only supports translations." Cuboid, ball or capsule shapes are recommended. — [Rapier character controller docs](https://rapier.rs/docs/user_guides/javascript/character_controller/)
- `@react-three/rapier`: `<Physics />` lazily initialises Rapier and "needs to be wrapped in `<Suspense />`"; automatic colliders are `"cuboid"`, `"ball"`, `"trimesh"`, `"hull"` or `false`; `timeStep` defaults to fixed 60 fps and `"vary"` may cause instability; `updateLoop="independent"` is meant for `<Canvas frameloop="demand">`; `useRapier` exposes `world`. — [react-three-rapier README](https://github.com/pmndrs/react-three-rapier)
- `@react-three/rapier` 2.2.0 depends on `@dimforge/rapier3d-compat` 0.19.2 while upstream is 0.21.0. — [package.json](https://unpkg.com/@react-three/rapier@2.2.0/package.json); [registry](https://registry.npmjs.org/@dimforge%2Frapier3d-compat)

#### Simpler approaches reported by practitioners

- A three.js forum answer for a multi-room interior recommends building floor collision as 2D shapes and using a 2D collision library to keep the camera away from the edges; clamping to one min/max box fails as soon as the plan is several rectangles. — [three.js forum: avoid collision with walls](https://discourse.threejs.org/t/avoid-collision-with-walls-first-person-control/45161)
- The same thread warns that with 3D raycasting, several rays are needed and "reacting to collisions (especially sliding along walls) is harder than detecting them." — [three.js forum: avoid collision with walls](https://discourse.threejs.org/t/avoid-collision-with-walls-first-person-control/45161)
- A user in that thread found raycast collision worked in the first room and failed in the others, and suspected reversed face normals. — [three.js forum: avoid collision with walls](https://discourse.threejs.org/t/avoid-collision-with-walls-first-person-control/45161)
- A procedural first-person city tour uses plain `Box3` colliders registered only within body height (about 0 to 3 m) plus `box` and `ramp` walkable surfaces, and moves in sub-steps, which the author says fixed falling through geometry at sprint speed and high frame rates. — [three.js forum: Forbidden City](https://discourse.threejs.org/t/procedurally-generated-forbidden-city-full-first-person-walkthrough-zero-external-3d-models/95838)
- That project also runs a headless "stepwalk" test that drives the real controller along fixed routes to catch falls. — [three.js forum: Forbidden City](https://discourse.threejs.org/t/procedurally-generated-forbidden-city-full-first-person-walkthrough-zero-external-3d-models/95838)
- MeshWalk is an octree-based character controller library aimed at third-person games; its `ThirdPersonCameraControls` extends camera-controls and sweeps a sphere (`collisionRadius` default 0.1) to keep the camera out of geometry. — [meshwalk repo](https://github.com/yomotsu/meshwalk)
- For click-to-move on a navmesh, `three-pathfinding` has a `clampStep` function. — [three.js forum: avoid collision with walls](https://discourse.threejs.org/t/avoid-collision-with-walls-first-person-control/45161)

#### Seeing through walls

- camera-controls tests camera collision with four rays from the near-plane corners, which shows the near-plane corners are the points that poke through walls first. — [camera-controls README](https://github.com/yomotsu/camera-controls)
- Working first-person examples use near 0.1 with capsule radius 0.35 (three.js) and capsule radius 0.3 (ecctrl, BVHEcctrl). — [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html); [ecctrl API](https://raw.githubusercontent.com/pmndrs/ecctrl/main/docs/api-reference.md); [BVHEcctrl](https://github.com/pmndrs/BVHEcctrl)
- `logarithmicDepthBuffer` uses `gl_FragDepth`, which "disables the Early Fragment Test optimization and can cause a decrease in performance"; `reversedDepthBuffer` (needs `EXT_clip_control`) is described as faster and more accurate. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)

### Inferences
- Comparison for a plan-driven apartment:

| Option | Dependencies | Fit for a flat apartment | Main risk |
|---|---|---|---|
| 2D circle vs wall segments (doors = gaps) | none | Best: the plan already is the collision data; trivial to unit test | Must hand-write segment push-out and corner cases; furniture needs extra 2D boxes or circles |
| three-mesh-bvh capsule vs merged mesh | `three-mesh-bvh` 0.10 | Good: handles any geometry including furniture and stairs; proven example | More code; collider mesh must be merged and kept in sync with the visual mesh |
| three.js `Octree` + `Capsule` | none (addons) | Good: about 20 lines; official example | Octree built once from a graph node; less flexible than BVH |
| Rapier KCC | WASM (`@dimforge/rapier3d-compat`), Suspense | Overkill: no dynamic bodies are needed | Async init, bundle size, version pinning in the R3F wrapper |
| ecctrl / BVHEcctrl / viverse | several | Overkill; character-game oriented | API churn, extra camera work |

- 2D recipe (my own, consistent with the sub-step and push-out logic in the cited examples): keep the player as a circle of radius r = 0.3 m at (x, z). Each frame, compute the desired move, split it so no sub-step exceeds r/2, and for every wall segment (expanded by half the wall thickness, or use the wall's two face lines) find the closest point on the segment; if the distance d < r, push the circle out by (r − d) along the normal and remove the velocity component into the wall. Running the loop two or three times per sub-step resolves corners. Sliding along walls falls out of this for free.
- Tunnelling check: at 1.4 m/s with delta clamped to 0.05 s the largest step is 0.07 m, far below r = 0.3 m, so even one step per frame is safe; sub-steps matter only for sprinting or thin obstacles.
- Door openings: generate the collision segments from the same wall-with-openings data that generates the wall meshes, so a door is simply a missing stretch of segment. Clear door width must exceed 2r (0.6 m); typical interior doors of 0.7 to 0.9 m leave little slack, so r = 0.25 m is a safer default for narrow plans.
- Near-plane maths (derived): for vertical FOV f, aspect a and near n, the near-plane corner is at distance n·sqrt(1 + tan²(f/2)·(1 + a²)) from the eye. With f = 70°, a = 16:9, n = 0.1 that is 0.174 m; with f = 75°, a = 21:9 it is 0.219 m. Any collision radius of 0.25 to 0.3 m therefore keeps the whole near plane inside the room. Using n = 0.05 halves those distances and gives extra margin for furniture colliders with smaller padding. With far set to about 50 to 100 m, depth precision is not a problem, so the logarithmic depth buffer is unnecessary.
- Walls must have real thickness or one-sided inner faces; either way the collider must stop the eye at least 0.25 m from the visible wall face, not from the wall centre line.

### Gaps
- No fetched open-source project implements circle-vs-segment collision from floor-plan data, so the 2D approach is not backed by a reference implementation here.
- How the Sims-style house builder and Tutelia implement collision is not described on the pages read.
- Rapier's `computedGrounded` was not found on the fetched docs page.
- The hosted demo page for the three-mesh-bvh example was not opened; only its source was read.

## 3. Mobile and accessibility: touch, click-to-walk, keyboard, reduced motion, no pointer lock

### Takeaway
Pointer lock does not exist on iOS Safari, so a phone needs its own scheme: a left-thumb joystick for movement and drag-to-look on the rest of the screen, plus a tap-the-floor or guided-tour mode as the lowest-effort fallback. Reduced-motion users should get instant cuts in place of camera flights and a slower walk, with a manual toggle because OS detection is not always reliable.

### Cited Findings
- caniuse lists Safari on iOS as not supporting the Pointer Lock API in every version through 26.6 (search snippet); a WebKit bug titled "Pointer Lock API is not supported on iPadOS or iOS" was filed in April 2024. — [caniuse pointerlock](https://caniuse.com/pointerlock); [WebKit bug mail](https://lists.webkit.org/pipermail/webkit-unassigned/2024-April/1158537.html)
- MDN marks the Pointer Lock API as "Limited availability" and not Baseline. — [MDN Pointer Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API)
- `nipplejs.create(options)` returns a manager. Options and defaults: `zone` (`'body'`), `mode` (`'dynamic'`, or `'static'`, `'semi'`), `position`, `color` (`'white'`), `size` (100), `threshold` (0.1), `fadeTime` (250), `multitouch` (false), `maxNumberOfJoysticks` (1), `dataOnly` (false), `restJoystick` (true), `restOpacity` (0.5), `lockX`/`lockY` (false), `shape` (`'circle'`), `follow` (false). — [nipplejs README](https://raw.githubusercontent.com/yoannmoinet/nipplejs/master/README.md)
- nipplejs events are `start`, `end`, `move`, `dir`, `plain`; `move` data includes `angle.radian`, `force`, `vector` (`x`, `y`) and `distance`; `manager.destroy()` removes everything. — [nipplejs README](https://raw.githubusercontent.com/yoannmoinet/nipplejs/master/README.md)
- ecctrl ships DOM touch controls (`Joystick`, `VirtualButton` from `ecctrl/input`) and BVHEcctrl ships a `Joystick` and `VirtualButton`. — [ecctrl API](https://raw.githubusercontent.com/pmndrs/ecctrl/main/docs/api-reference.md); [BVHEcctrl](https://github.com/pmndrs/BVHEcctrl)
- The open-source Sims-style house builder gives touch screens a thumb stick in walkthrough mode, with a docked touch HUD. — [threejs-sims-house-builder](https://github.com/ch-bas/threejs-sims-house-builder)
- Tutelia's walkthrough supports mouse, touch and keyboard, and starts phones on a light quality profile. — [three.js forum: Tutelia](https://discourse.threejs.org/t/tutelia-from-a-2d-floor-plan-to-a-3d-house-you-can-walk-through-in-the-browser/95545)
- The viverse first-person tutorial sets `touchAction: 'none'` on the `Canvas` style. — [viverse tutorial](https://pmndrs.github.io/viverse/tutorials/first-person)
- three.js `FirstPersonControls` got "a new interaction model and improved mobile support" in r184. — [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- A Matterport-style interior demo uses mouse-driven navigation with camera transitions to target points, and offers a separate free-walk mode. — [three.js forum: interior virtual tour](https://discourse.threejs.org/t/interior-virtual-tour-demo-with-bananas/80292)
- Reduced motion in that demo: detect with `window.matchMedia('(prefers-reduced-motion:reduce)').matches`, skip the camera transition and multiply walking speed by 0.5. — [three.js forum: interior virtual tour](https://discourse.threejs.org/t/interior-virtual-tour-demo-with-bananas/80292)
- In the same thread a tester reported the media query did not work for them on Windows 7 and Ubuntu 24.04 in Chrome and Firefox, so the author planned a UI toggle as a fallback; teleport-style navigation was suggested for motion-sensitive users. — [three.js forum: interior virtual tour](https://discourse.threejs.org/t/interior-virtual-tour-demo-with-bananas/80292)
- camera-controls can fly to a spot with `moveTo( x, y, z, enableTransition )` or `setLookAt(..., enableTransition)` and its touch config defaults to `touches.one = TOUCH_ROTATE`. — [camera-controls README](https://github.com/yomotsu/camera-controls)
- NYT's three-story-controls has `StoryPointControls` (move between fixed points) and `PathPointControls`, with `KeyboardAdaptor`, `PointerAdaptor`, `SwipeAdaptor` and `WheelAdaptor` for input. — [three-story-controls](https://github.com/nytimes/three-story-controls)
- The official pointer-lock example maps both WASD and the arrow keys to movement. — [misc_controls_pointerlock.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/misc_controls_pointerlock.html)

### Inferences
- Pick the scheme by capability, not by user agent: use the pointer-lock scheme when `'requestPointerLock' in Element.prototype` and `matchMedia('(pointer: fine)').matches`; otherwise use the touch scheme. If a lock request rejects or `pointerlockerror` fires, fall back to drag-to-look (pointer down + move rotates the camera) so desktop users in sandboxed iframes are not stuck.
- Touch layout: nipplejs in `'static'` or `'semi'` mode in the bottom-left zone for movement; one-finger drag anywhere else for look, at roughly 0.004 to 0.006 rad per CSS pixel (touch drags are shorter than mouse sweeps; this number is an estimate, not sourced). Set `touch-action: none` on the canvas and stop the page from scrolling while in walk mode.
- Tap-to-walk is cheap when collision is 2D: raycast the tap onto the floor plane, clamp the target to walkable space, and move there in a straight line at walk speed, stopping at the first wall hit. A navmesh (`three-pathfinding`) is only needed if the path must go round corners.
- A guided tour (one camera stop per room, Next/Back buttons) is the most robust fallback for screen-reader, keyboard-only and low-end users; the room list can be generated from the plan. Each stop should have a text label so the page carries meaning without the 3D.
- Keyboard-only needs a look control that the official examples lack: arrow left/right (or Q/E) to turn at about 90° per second, arrow up/down to walk, Esc to leave walk mode, and visible focus on all overlay buttons.
- Under reduced motion: no head-bob, no eased fly-ins (cut instantly or cross-fade), walk speed halved, and scroll scrubbing replaced by discrete steps.

### Gaps
- Current Chrome for Android and Samsung Internet pointer-lock support was inconsistent across the caniuse tables returned by search and was not resolved.
- No measured recommendation for touch-look sensitivity was found.
- No accessibility guidance specific to WebGL walkthroughs (WCAG mapping, screen-reader patterns) was found in the sources read.
- nipplejs v1 migration notes were linked from the README but not read.

## 4. Scroll-to-walk handoff and back

### Takeaway
No public write-up of a scroll-scrubbed camera handing over to free walking was found; the building blocks are documented, though. The safe pattern is: one camera object for both modes, end the scroll path exactly at a legal standing pose (eye height, no roll, inside the collision bounds), switch on an explicit "Walk inside" click (which also supplies the user gesture pointer lock needs), freeze the scroller while walking, and on exit animate back to the stored scroll pose before unfreezing.

### Cited Findings
- Camera jumps after an animation happen because the controls keep their own state: with OrbitControls, "camera position and rotation will be automatically overridden on the next frame", and after disabling and re-enabling "they'll jump the camera back to where they left of". The fix is to sync the controls' state (position and target) from the camera before enabling them. — [three.js forum 64330](https://discourse.threejs.org/t/orbitcontrols-moves-on-1st-mouse-after-setting-camera-information/64330)
- `PointerLockControls` applies mouse deltas to an Euler in `'YXZ'` order and clamps pitch, so it works in yaw and pitch only. — [PointerLockControls.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/controls/PointerLockControls.js)
- An older forum thread notes the pointer-lock controls misbehave when the camera starts with an unexpected rotation ("it assume the camera has no rotation") (search snippet). — [three.js forum 1770](https://discourse.threejs.org/t/pointerlock-with-camera-z-up/1770.md)
- drei `ScrollControls` props and defaults: `pages` 1, `distance` 1, `damping` 0.2 (seconds), `horizontal` false, `infinite` false (experimental), `eps` 0.00001, `maxSpeed` Infinity, `enabled` (boolean), `prepend`, `style`. `useScroll()` gives `offset` (0 to 1, damped), `delta`, `range()`, `curve()`, `visible()`. — [drei ScrollControls docs](https://drei.docs.pmnd.rs/controls/scroll-controls)
- `ScrollControls` "creates an HTML scroll container in front of the canvas". — [drei ScrollControls docs](https://drei.docs.pmnd.rs/controls/scroll-controls)
- GSAP ScrollTrigger: `scrub: true` ties animation progress to scroll and a number is the catch-up time in seconds; `pin` holds an element; instances have `disable( revert, allowAnimation )`, `enable( reset )`, `kill()`, `scroll( position )` and a read-only `progress`; `ScrollTrigger.normalizeScroll()` moves scrolling to the JS thread and stops the mobile address bar from showing and hiding. — [GSAP ScrollTrigger docs](https://gsap.com/docs/v3/Plugins/ScrollTrigger/)
- Lenis: `stop()` pauses scrolling and `start()` resumes it; `scrollTo( target, { immediate, lock, force, onComplete } )`; getters `scroll`, `progress`, `isStopped`, `isLocked`; `data-lenis-prevent` on an element stops smooth-scroll handling inside it. Options include `lerp` 0.1, `duration` 1.2, `smoothWheel` true, `syncTouch` false, `autoRaf` false. — [Lenis README](https://raw.githubusercontent.com/darkroomengineering/lenis/main/README.md)
- NYT three-story-controls bundles both halves in one toolkit: `ScrollControls` (scrubs the camera along an `AnimationClip`), `FreeMovementControls` (first-person movement), `StoryPointControls`, `PathPointControls` and `ThreeDOFControls`, all driving one `CameraRig`; each scheme is turned on with `enable()` and updated in the render loop. It requires three r129+ and gsap 3.6.1, is Apache-2.0 and "provided as-is". — [three-story-controls](https://github.com/nytimes/three-story-controls)
- Demos: [FreeMovement](https://nytimes.github.io/three-story-controls/examples/demos/freemove), [Scroll + 3DOF](https://nytimes.github.io/three-story-controls/examples/demos/scroll-controls), [StoryPoints](https://nytimes.github.io/three-story-controls/examples/demos/story-points). — [three-story-controls](https://github.com/nytimes/three-story-controls)
- camera-controls transitions (`setLookAt(..., true)`, `smoothTime` 0.25) are interruptible and report completion through the `rest` event. — [camera-controls README](https://github.com/yomotsu/camera-controls)
- A pointer lock request must come from a user gesture. — [MDN Pointer Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API)
- In R3F, switching stages should be done by toggling `visible` or flags, not mounting and unmounting, because "buffers and materials get re-initialized/compiled, which can be expensive." — [R3F pitfalls](https://r3f.docs.pmnd.rs/advanced/pitfalls)
- A robustness checklist from a third-party "3D virtual tour" skill write-up: interrupt a transition with another destination, Escape, a resize or a hidden tab, and "confirm one active camera owner and no stuck scroll lock" (search snippet). — [ui-skills: 3d virtual tour](https://www.ui-skills.com/skills/mengto/3d-virtual-tour)

### Inferences
- State machine: `scroll` → `entering` → `walk` → `exiting` → `scroll`. Exactly one "camera owner" writes the camera each frame; every other writer is disabled. This is the single most important rule, because the documented jump bugs all come from two owners.
- Entering: (1) the scroll path's last keyframe is a standing pose at eye height with zero roll and pitch inside the look clamp; (2) the "Walk inside" button appears only when scroll progress is near 1; (3) on click, record `scrollY`, freeze scrolling (`lenis.stop()`, or `ScrollTrigger` `disable()`, or `overflow: hidden` on the scroll container), read yaw and pitch from the camera quaternion with `Euler.setFromQuaternion(q, 'YXZ')` and seed the walk controller with them; (4) request pointer lock inside the same click handler; (5) if the scroll pose is not already the standing pose, tween position and yaw/pitch for 0.6 to 1.0 s first, and start walking on completion.
- Exiting (Esc or an "Exit" button): release pointer lock, tween from the current pose to the stored scroll pose, then unfreeze scrolling and restore `scrollY`. Because Esc is also the browser's unlock key, treat `unlock` as "pause" (overlay with Resume and Back to tour) and only run the exit tween when the user picks "Back to tour".
- With drei `ScrollControls`, the scroll container sits in front of the canvas and would swallow pointer events in walk mode; set `enabled={false}` and/or `pointer-events: none` on it during walking, and prefer keeping it mounted. A plain page scroll (native or Lenis) with a fixed canvas is easier to freeze than an in-canvas scroll container.
- Scroll damping means the camera is still easing after the wheel stops. Start the handoff from the camera's actual current pose, not from the pose implied by the raw scroll offset.
- Under reduced motion, replace both tweens with a short cross-fade.

### Gaps
- No case study or open-source site demonstrating a scroll-scrubbed camera handing over to pointer-lock walking and back was found. three-story-controls is the closest, and its README gives no guidance on switching between schemes.
- What drei `ScrollControls` does internally when `enabled` is false is undocumented on the page read.
- Whether Lenis `stop()` also blocks keyboard and scrollbar scrolling is not stated in its README.
- GSAP's current licence terms were not read; the npm licence field says "Standard 'no charge' license", so check them before shipping.

## 5. Look and feel: making a code-built interior look warm and believable

### Takeaway
The biggest gains for the least work, in order, are: correct colour management with a filmic tone mapper (AgX or Neutral) and an environment map; screen-space ambient occlusion (N8AO); one shadow-casting "sun" through the windows with the shadow map baked once; a real wood-floor PBR texture set; then bevels, skirting boards and door frames. Runtime lightmap baking is not production-ready in the R3F ecosystem (the pmndrs lightmap package has not been published since 2022), so plan on real-time lighting plus AO.

### Cited Findings

#### Renderer, tone mapping and colour

- `WebGLRenderer.toneMapping` accepts `NoToneMapping | LinearToneMapping | ReinhardToneMapping | CineonToneMapping | ACESFilmicToneMapping | CustomToneMapping | AgXToneMapping | NeutralToneMapping`; the default is `NoToneMapping`; `toneMappingExposure` defaults to 1. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)
- `outputColorSpace` defaults to `SRGBColorSpace`. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)
- The constructor option `outputBufferType` defaults to `UnsignedByteType`; "Use `HalfFloatType` for HDR rendering with tone mapping and post-processing support." The docs also list a `renderer.setEffects( effects )` method for post-processing effects. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)
- Colour textures such as `.map` and `.emissiveMap` must be tagged `SRGBColorSpace`; textures without colour data (normal, roughness) keep the default `NoColorSpace`; HDR textures (`.exr`, `.hdr`) are `LinearSRGBColorSpace` by default (search snippet of the manual; a direct fetch of the manual page returned 404). — [three.js manual: color management](https://threejs.org/manual/en/color-management.html); [three.js forum 81423](https://discourse.threejs.org/t/docs-which-material-textures-must-be-srgbcolorspace/81423)
- A forum thread notes three.js defaults textures to `NoColorSpace` while R3F sets `SRGBColorSpace` by default (search snippet). — [three.js forum 79568](https://discourse.threejs.org/t/different-texture-colors-between-vite-threejs-and-vite-r3f/79568.md)
- In R3F, colours created outside the `Canvas` need `THREE.ColorManagement.enabled = true`. — [R3F scaling performance](https://r3f.docs.pmnd.rs/advanced/scaling-performance)

#### Lighting recipes seen in working projects

- three.js FPS example: `HemisphereLight( 0x8dc1de, 0x00668d, 1.5 )` plus `DirectionalLight( 0xffffff, 2.5 )` with `castShadow`, shadow map 1024 × 1024, `shadow.radius = 4`, `shadow.bias = -0.00006`, `renderer.shadowMap.type = THREE.VSMShadowMap`, `renderer.toneMapping = THREE.ACESFilmicToneMapping`. — [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html)
- Tutelia (floor plan to walkable house, three.js r185): real-time lighting only, nothing baked; sun position follows the chosen hour and season; PCF shadow maps; GTAO; the post chain ends with a LUT colour curve; exposure is fixed. — [three.js forum: Tutelia](https://discourse.threejs.org/t/tutelia-from-a-2d-floor-plan-to-a-3d-house-you-can-walk-through-in-the-browser/95545)
- Tutelia keeps every lamp as a real light in a fixed pool and dims by setting intensity to 0, because changing the number of active lights "recompiles every material" and caused a freeze of about two seconds. — [three.js forum: Tutelia](https://discourse.threejs.org/t/tutelia-from-a-2d-floor-plan-to-a-3d-house-you-can-walk-through-in-the-browser/95545)
- The Forbidden City walkthrough uses SSAO with normals rebuilt from depth, bloom and FXAA, and a shadow camera that follows the player. — [three.js forum: Forbidden City](https://discourse.threejs.org/t/procedurally-generated-forbidden-city-full-first-person-walkthrough-zero-external-3d-models/95838)
- `RectAreaLight( color, intensity, width, height )` "can be used to simulate light sources such as bright windows or strip lighting", with three limits: "There is no shadow support", "Only PBR materials are supported", and `RectAreaLightUniformsLib.init()` must be called for `WebGLRenderer`. — [RectAreaLight docs](https://threejs.org/docs/pages/RectAreaLight.html.md)
- Shadow-related migration notes: r182 deprecated `PCFSoftShadowMap` (PCF is now soft); r183 says shadow bias values may need to be reduced or removed with the improved WebGPU shadows. — [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- Forum users upgrading to r182 reported pixelated shadows, broken point-light shadows traced to a `shadow.bias` value, and a lower limit on the number of lights (search snippets; single-user reports). — [three.js forum 88746](https://discourse.threejs.org/t/shadow-pixelation-issue-in-three-js-0-182-0/88746); [three.js forum 88891](https://discourse.threejs.org/t/upgrading-to-r182-incorrect-point-light-shadows/88891); [three.js forum 88721](https://discourse.threejs.org/t/max-texture-units-in-threejs-r182/88721)

#### Soft shadows helpers in drei

- `SoftShadows` injects percentage-closer soft shadows (PCSS) into three's shader chunk. Props: `size` 25, `samples` 10, `focus` 0. Mounting or unmounting it recompiles all shaders. — [drei SoftShadows docs](https://raw.githubusercontent.com/pmndrs/drei/master/docs/shaders/soft-shadows.mdx)
- In drei 10.7.9 the component rewrites `THREE.ShaderChunk.shadowmap_pars_fragment`, carries a comment that "PCF shadows use a comparison sampler in newer three.js versions", and logs "[SoftShadows] Could not find injection point in shadow shader" when the chunk does not match. — [drei softShadows.js](https://unpkg.com/@react-three/drei@10.7.9/core/softShadows.js)
- `AccumulativeShadows` is "A planar, Y-up oriented shadow-catcher" that accumulates soft shadows over frames. Defaults: `frames` 40, `blend` 100, `opacity` 1, `alphaTest` 0.65, `color` black, `colorBlend` 2, `resolution` 1024. It has "zero performance impact after all frames have accumulated" and is paired with `RandomizedLight`. — [drei AccumulativeShadows docs](https://raw.githubusercontent.com/pmndrs/drei/master/docs/staging/accumulative-shadows.mdx)
- `BakeShadows` sets `gl.shadowMap.autoUpdate = false` and `gl.shadowMap.needsUpdate = true`, so shadow maps render once. — [drei BakeShadows.js](https://unpkg.com/@react-three/drei@10.7.9/core/BakeShadows.js)
- `renderer.shadowMap.autoUpdate`: "If you do not require dynamic lighting / shadows, you may set this to `false`"; `needsUpdate = true` refreshes on the next render. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)

#### Ambient occlusion

- N8AO is a screen-space AO implementation for three.js focused on temporal stability and artist control; it needs WebGL 2 and is not compatible with WebGPU yet. — [N8AO README](https://github.com/N8python/n8ao)
- Usage: `N8AOPass( scene, camera, width, height )` replaces the `RenderPass` in three's `EffectComposer`; `N8AOPostPass` is for pmndrs `postprocessing` and needs a `RenderPass` before it. — [N8AO README](https://github.com/N8python/n8ao)
- `@react-three/postprocessing` 3.2.2 exports an N8AO pass (`./passes/N8AO`) alongside `SMAA`, `FXAA`, `ToneMapping`, `LUT`, `Vignette`, `Bloom`, `SSAO`. — [@react-three/postprocessing index.d.ts](https://unpkg.com/@react-three/postprocessing@3.2.2/dist/index.d.ts)
- `aoRadius` is in world units and should be "one or two magnitudes less than scene scale" (0.1 to 1 for a 10-unit scene); `distanceFalloff` default 1; `intensity` default 5, where about 2 is soft and 5 is prominent; `color` tints the AO to fake bounce light. — [N8AO README](https://github.com/N8python/n8ao)
- Quality modes via `setQualityMode`: Performance (8 AO / 4 denoise samples, "a bit noisy", for mobile and low-end iGPUs), Low (16/4), Medium (16/8, default), High (64/8), Ultra (64/16). `halfRes = true` gives a 2x to 4x speedup. Changing quality recompiles the shader, so set it once at start-up. — [N8AO README](https://github.com/N8python/n8ao)
- `gammaCorrection` is on by default and should be turned off if a later pass applies it. — [N8AO README](https://github.com/N8python/n8ao)
- Transparent objects with `depthWrite` disabled do not occlude; transparent objects are rendered twice, which costs performance when they cover much of the screen; `userData.treatAsOpaque = true` makes N8AO ignore transparency. — [N8AO README](https://github.com/N8python/n8ao)
- Licence conflict: the README says N8AO is CC0, while the npm registry lists the licence as ISC. — [N8AO README](https://github.com/N8python/n8ao); contradicted by [registry](https://registry.npmjs.org/n8ao)
- three.js ships its own `GTAOPass` addon (file present in r187). — [unpkg three@0.187.0](https://unpkg.com/three@0.187.0/examples/jsm/postprocessing/GTAOPass.js)

#### Environment maps

- drei `Environment` props include `preset`, `files`, `path`, `background`, `backgroundBlurriness`, `environmentIntensity`, `environmentRotation`, `resolution` (256), `frames`, `near`, `far`, `ground`, `scene`. — [drei Environment docs](https://github.com/pmndrs/drei/blob/master/docs/staging/environment.mdx)
- Presets map to HDRI Haven files, for example `apartment` (lebombo_1k.hdr), `lobby` (st_fagans_interior_1k.hdr), `sunset` (venice_sunset_1k.hdr), `studio` (studio_small_03_1k.hdr); the docs warn "`preset` property is not meant to be used in production environments and may fail as it relies on CDNs." — [drei Environment docs](https://github.com/pmndrs/drei/blob/master/docs/staging/environment.mdx)
- An environment can be generated with no file at all: children of `Environment` render into an off-screen buffer captured by a cube camera. drei also ships a `Lightformer` component (file present in 10.7.9). — [drei Environment docs](https://github.com/pmndrs/drei/blob/master/docs/staging/environment.mdx); [drei Lightformer.js](https://unpkg.com/@react-three/drei@10.7.9/core/Lightformer.js)
- three.js ships a code-generated `RoomEnvironment` addon; its scene position changed in r183 so lighting from it looks different, and PMREM reflections changed in r181 and r187. — [unpkg three@0.187.0](https://unpkg.com/three@0.187.0/examples/jsm/environments/RoomEnvironment.js); [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)

#### Baked lighting at load

- `@react-three/lightmap` is an "In-browser lightmap and ambient occlusion (AO map) baker for react-three-fiber and ThreeJS"; it renders on "a separate hidden canvas and WebGL context" and assigns the result as the lightmap. Its own wishlist says denoising is not proper yet, optimisation is needed, bake-only lights are unsupported, and the lightmap is indirect-only. Its example uses `boxBufferGeometry`. — [react-three-lightmap README](https://raw.githubusercontent.com/pmndrs/react-three-lightmap/master/README.md)
- That package's last npm publish was 2022-01-22. — [registry](https://registry.npmjs.org/@react-three%2Flightmap)
- three.js has a `ProgressiveLightMap` addon (`three/addons/misc/ProgressiveLightMap.js`): `new ProgressiveLightMap( renderer, lightMapRes )`, `addObjectsToLightMap( objects )`, and per frame `update( camera, blendWindow, blurEdges )`. The official example uses a 1024 lightmap, 512 shadow maps, 8 directional lights jittered each frame, blend window 200. — [webgl_shadowmap_progressive.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/webgl_shadowmap_progressive.html)
- `three-gpu-pathtracer` describes itself as a "Path tracing renderer and utilities for three.js built on top of three-mesh-bvh." — [three-gpu-pathtracer package.json](https://unpkg.com/three-gpu-pathtracer@0.0.30/package.json)
- Hand-made baked scenes get strong results at low cost: a Matterport-style demo of a 230 m² apartment uses baked textures on a model reduced to 70,000 polygons. — [three.js forum: interior virtual tour](https://discourse.threejs.org/t/interior-virtual-tour-demo-with-bananas/80292)

#### Free materials and models (licences)

- Poly Haven: "Our assets are all licensed as CC0"; "You can use our assets for any purpose"; "You do not need to give credit." Site content other than the assets is protected, and scraping without permission is prohibited. — [Poly Haven licence](https://polyhaven.com/license)
- Poly Haven API: base `https://api.polyhaven.com`, free for any purpose including commercial; products that use the live API to show Poly Haven content need a reasonably visible credit; calls "must be made with a unique "Referer" header or user-agent"; the credit clause does not apply to CC0 assets "once downloaded or self-hosted". — [Poly Haven Public-API](https://github.com/Poly-Haven/Public-API); [API ToS](https://raw.githubusercontent.com/Poly-Haven/Public-API/master/ToS.md)
- A Poly Haven texture's file list has the maps `Diffuse`, `nor_dx`, `nor_gl`, `Rough`, `AO`, `arm`, `Displacement` in `1k`/`2k`/`4k`/`8k` and `jpg`/`png`/`exr`, plus `blend`, `gltf` and `mtlx` bundles. URL pattern example: `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wood_floor_deck/wood_floor_deck_diff_1k.jpg` (925,789 bytes); the 4k PNG roughness map of the same asset is 40,615,351 bytes. — [Poly Haven files API](https://api.polyhaven.com/files/wood_floor_deck)
- ambientCG: Creative Commons CC0 1.0 Universal; "You don't need to give credit"; "You can include the raw files in your project." — [ambientCG licence](https://docs.ambientcg.com/license/)
- Kenney: "all game assets on the asset pages are public domain licensed (CC0)"; "You're free to use them, even in commercial projects." — [Kenney support](https://kenney.nl/support)
- Kenney Furniture Kit: 140 assets, CC0, released 2018-10-20, tagged tables, chairs, beds. — [Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit)
- Quaternius: "each kit uses either CC0 or the QAL License"; QAL "does not allow direct reselling"; attribution is not necessary; models come as `.blend` and FBX. — [Quaternius FAQ](https://quaternius.com/faq.html)
- Poly Pizza: over 7,000 low-poly models described as Creative Commons and public domain; an API is announced but not yet available. — [Poly Pizza fact sheet](https://poly.pizza/docs/press)
- Poly Pizza licences vary per model and credits lists show many marked CC-BY with attribution (search snippet). — [itch.io credits example](https://itch.io/post/15772989)
- The MIT-licensed Sims-style house builder ships 181 furniture items defined in code (`components/room-organizer/three/builders/`), and its character model is from Quaternius' Universal Animation Library under CC0. — [threejs-sims-house-builder](https://github.com/ch-bas/threejs-sims-house-builder)
- The Forbidden City project builds everything from code ("Nothing is a downloaded model"), uses a handful of bitmaps plus procedural canvas drawing for textures (about 10 MB), and models at metric 1:1 scale. — [three.js forum: Forbidden City](https://discourse.threejs.org/t/procedurally-generated-forbidden-city-full-first-person-walkthrough-zero-external-3d-models/95838)

#### Geometry details and glass

- three.js has a `RoundedBoxGeometry` addon and drei has `RoundedBox`, `Edges`, `ContactShadows`, `MeshReflectorMaterial` and `MeshTransmissionMaterial` (files present in the published packages). — [unpkg three@0.187.0](https://unpkg.com/three@0.187.0/examples/jsm/geometries/RoundedBoxGeometry.js); [unpkg drei 10.7.9](https://unpkg.com/@react-three/drei@10.7.9/core/RoundedBox.js)
- `RoundedBoxGeometry(1.0, 2.0, 1.0, 10, 0.5)` is used in a maintained example (width, height, depth, segments, radius). — [characterMovement.js](https://raw.githubusercontent.com/gkjohnson/three-mesh-bvh/master/example/characterMovement.js)
- Transmission is costly: `renderer.transmissionResolutionScale` exists because "Lowering this value can result in significant performance improvements when using `MeshPhysicalMaterial#transmission`." — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)

### Inferences
- Ranked by quality gained per hour of work:
  1. Tone mapping and colour: `AgXToneMapping` or `NeutralToneMapping` (ACES pushes saturated colours and warm whites harder; AgX is flatter and needs a little contrast and exposure lift), exposure about 1.0 to 1.3, sRGB output, correct `colorSpace` on every texture. Unlit-looking grey boxes are mostly a tone-mapping and lighting problem.
  2. An environment map for soft fill and reflections: `RoomEnvironment` through `PMREMGenerator` (pure code, no download) or one self-hosted 1k interior HDRI from Poly Haven. Keep environment intensity low (about 0.3 to 0.6) so the sun still reads.
  3. N8AO with `aoRadius` about 0.4 to 0.8 m, `intensity` 2 to 3, `distanceFalloff` 1, a warm dark `color` (for example a deep brown) and `halfRes` on. This is what grounds furniture and darkens wall-floor-ceiling corners, replacing most of what a lightmap would add.
  4. One warm directional "sun" (colour near 0xfff1e0) aimed through the windows, casting shadows, with the shadow frustum fitted tightly to the apartment bounds (about 2048 map for a 10 to 15 m flat), then frozen with `shadowMap.autoUpdate = false`. Window-shaped light patches on the floor are the single strongest "real room" cue.
  5. Cool, weak sky fill: `HemisphereLight` (sky bluish, ground warm bounce colour of the floor). Optionally a `RectAreaLight` per window facing inward for soft window glow; it casts no shadows and only lights Standard/Physical materials, so it complements the sun and cannot replace it. Keep the count low (two to four).
  6. Materials: wood floor from Poly Haven or ambientCG at 1k or 2k (diffuse + normal + roughness, or the packed `arm` map), plank direction aligned to the longest room axis, `RepeatWrapping` with repeat set from real-world size (most sets cover about 2 to 3 m; check each asset). Walls: plain off-white `MeshStandardMaterial`, roughness about 0.9, optionally a faint plaster normal map. Bathrooms and kitchens: a tile set. Self-host every file.
  7. Trim that breaks the "boxes" look: skirting boards (about 0.08 to 0.1 m high, 0.012 to 0.015 m deep) along every wall segment, door frames and architraves around openings, window frames with a sill, a thin ceiling cornice or a slightly darker ceiling, and 2 to 5 mm bevels on furniture edges (`RoundedBoxGeometry`). These are all generated from the same wall-segment data.
  8. Glass: a thin `MeshPhysicalMaterial` or `MeshStandardMaterial` with `transparent`, low opacity (0.1 to 0.2), low roughness and `depthWrite: false`, plus the environment map for reflections. Avoid `transmission` (extra render pass). Put a bright sky-coloured plane or the environment background outside the window so it reads as daylight.
  9. Furniture: procedural boxes with bevels are consistent in style and scale and cost nothing to load; the Sims-style builder shows 181 code-built items is feasible. CC0 packs (Kenney) are low-poly and flat-shaded, which clashes with PBR walls unless the whole scene adopts that style. Pick one style for the whole scene.
- True scale for imported models: treat 1 unit as 1 metre everywhere. On load, measure the model with `Box3().setFromObject(model)` and scale it so one known dimension matches a catalogue value kept in code (for example bed 2.0 m long, door 2.0 to 2.1 m high, seat height 0.45 m, table height 0.75 m, counter 0.9 m), then drop it so its bounding-box minimum y sits on the floor. Do not trust a pack's native units.
- PCSS via drei `SoftShadows` is risky on r182+: three's shadow code was reworked and drei patches a shader chunk by string search. The built-in soft `PCFShadowMap` or `VSMShadowMap` with `shadow.radius` is the safer path.
- `AccumulativeShadows` only catches shadows on one horizontal plane, so in an apartment it can soften furniture shadows on the floor but cannot shade walls; AO does that job.
- A realistic route to "baked" quality without modelling software is the `ProgressiveLightMap` addon run for a few hundred frames behind the loading screen, then frozen. It needs non-overlapping lightmap UVs, which generated box and plane geometry can supply by construction. Treat this as an optional stretch goal.
- Pin `three` to 0.187.x. `postprocessing` 6.39.6 declares `three < 0.188.0`, and r188 changes hemisphere/ambient specular and AO behaviour, which would shift the tuned look.

### Gaps
- No controlled comparison of AgX, Neutral and ACES for interiors was found; the tone-mapping advice above is judgement.
- Kenney Furniture Kit file formats (GLB/FBX/OBJ) and model scale were not confirmed from the asset page.
- Whether Poly Haven permits hot-linking asset files from its CDN in production is not stated in its API terms; self-hosting avoids the question.
- The physical size each Poly Haven or ambientCG texture covers (for setting repeat) was not looked up.
- `ProgressiveLightMap`'s UV requirement and its behaviour on r187 were not verified; the example page does not state limits.
- Whether `three-gpu-pathtracer` can output lightmaps (as opposed to rendering to screen) was not verified.
- The three.js manual page on colour management could not be fetched directly; its rules are reported from search snippets.
- N8AO's exact prop names in the `@react-three/postprocessing` wrapper were not read (only the export was confirmed).
- That three.js expects OpenGL-convention normal maps (Poly Haven's `nor_gl`, not `nor_dx`) is standard knowledge but was not sourced here.
- Bruno Simon's "My Room in 3D" (baked-texture room) was located but its build details are not stated on the repo page read.

## 6. Ceilings and cutaways: dollhouse view from above, full room once inside

### Takeaway
Two documented techniques cover this: toggle each wall's (and the ceiling's) visibility from the dot product of its outward direction and the camera direction, or give walls and ceiling one-sided materials whose faces point into the room so they vanish when seen from outside. For a scroll-then-walk page the simplest robust rule is state-based: ceiling hidden (or faded) in overview mode and shown once the camera is below ceiling height, using `visible` or opacity, never mount/unmount.

### Cited Findings
- Dot-product cutaway (hard): each wall's local Z axis points outward, then `wall.getWorldDirection( v ); camera.getWorldDirection( u ); wall.visible = v.dot(u) > 0;`. — [three.js forum 57521](https://discourse.threejs.org/t/is-it-possible-to-make-a-3d-wall-visible-only-from-one-side-in-three-js/57521)
- Soft variant: `wall.material.opacity = 2*v.dot(u);`. Live demo: [CodePen by PavelBoytchev](https://codepen.io/boytchev/pen/xxMZzJx). — [three.js forum 57521](https://discourse.threejs.org/t/is-it-possible-to-make-a-3d-wall-visible-only-from-one-side-in-three-js/57521)
- For that to work per wall, each wall needs its own material instance (`material.clone()`) and opposite walls must be rotated by π so both face outward; sharing one material made a parallel wall disappear too. — [three.js forum 67140](https://discourse.threejs.org/t/interior-design-wall-visibility/67140)
- One-sided materials: making the wall material one-sided makes the mesh invisible from its back face; an apartment tour example is linked. — [three.js forum 76334](https://discourse.threejs.org/t/how-to-hide-walls-when-dynamic-based-on-camera-position/76334); [theneoverse apartment tour](https://theneoverse.web.app/#realtours&&tours=apartment)
- For thick walls, a suggestion is to split each wall into separate inner and outer faces whose normals point toward the room centre; the plain single-plane trick "didn't work for thick walls". — [three.js forum 57521](https://discourse.threejs.org/t/is-it-possible-to-make-a-3d-wall-visible-only-from-one-side-in-three-js/57521)
- The Sims-style builder's hero screenshot shows "walls cut away" in its build view and it has a separate first-person walkthrough mode. — [threejs-sims-house-builder](https://github.com/ch-bas/threejs-sims-house-builder)
- Matterport-style dollhouse views are described by forum members as a rough 3D model textured by projecting panoramas onto it, with smooth walkthroughs relying on that underlying model and blended environment maps; no implementation is given. — [three.js forum 36891](https://discourse.threejs.org/t/matterport-features-for-threejs/36891)
- R3F guidance: pass `visible={...}` in preference to conditional rendering, because remounting re-initialises buffers and recompiles materials. — [R3F pitfalls](https://r3f.docs.pmnd.rs/advanced/pitfalls)
- `renderer.clippingPlanes` (global, world space) and `localClippingEnabled` (per-object planes) exist for cutting geometry away. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)

### Inferences
- Recommended behaviour for scroll-then-walk:
  - Overview (camera above ceiling height): ceiling hidden; walls either full height with the dot-product rule hiding those facing the camera, or cut down to a uniform low height (about 1.0 to 1.2 m) for a clean dollhouse. The dot-product rule suits a slowly orbiting scroll camera; a fixed top-down shot needs only the ceiling hidden.
  - Descent: fade the ceiling in (opacity 0 to 1 over the last part of the scroll path, as the camera drops below ceiling height) and restore full-height, fully visible walls before the camera reaches eye height.
  - Walk: everything visible, walls double-sided or closed boxes so nothing leaks.
- Build each wall as inner face(s) + outer face + top cap, with the ceiling a separate mesh per room. That makes per-face culling, per-wall fading and low-wall cutaways all trivial, and gives the collision segments for free.
- Lighting consistency is the hidden problem: an object with `visible = false` casts no shadow, so hiding the ceiling lets the sun flood the rooms from above and the look changes between overview and walk. Options, in order of simplicity: accept a brighter "model" look in overview and cross-fade lighting with the ceiling; or keep the ceiling in the shadow pass while hiding it from the camera by assigning the camera and the ceiling to different layers only for the colour pass (needs testing); or bake the shadow map once with the ceiling in place and freeze it (`shadowMap.autoUpdate = false`) before hiding the ceiling, which works because the frozen shadow map no longer depends on visibility.
- Fading needs `transparent = true`; switch the material back to opaque when the fade ends so the ceiling writes depth normally and AO treats it as solid.
- Screen-space AO will darken the cut edges of walls in the overview; a lower AO intensity in overview mode avoids dirty rims.

### Gaps
- No source describes how Matterport or a real-estate viewer implements the dollhouse-to-inside transition for the ceiling specifically; the forum thread covers panorama projection only.
- The claim that hidden objects do not cast shadows, and the layers and frozen-shadow workarounds, are from general three.js knowledge and were not verified against docs in this session.
- How the Sims-style builder implements its wall cutaway was not read from its source.

## 7. Performance: 60 fps on a laptop, usable on a phone

### Takeaway
A small apartment fits easily inside the documented budget (a few hundred draw calls, hard ceiling 1000) if repeated trim and furniture parts are merged or instanced, shadows are rendered once, DPR is capped and stepped down by a frame-time governor, and post-processing is limited to half-resolution AO. The frame-killers reported by real projects are shader recompiles (changing light counts, mounting effects late) and unbounded pixel ratio on phones.

### Cited Findings

#### Budgets and measurement

- "Each mesh is a draw call": R3F's docs set a hard ceiling of 1000 draw calls and recommend "a few hundred or less". — [R3F scaling performance](https://r3f.docs.pmnd.rs/advanced/scaling-performance)
- `renderer.info.render.calls` and `.triangles` report draw calls and triangles per frame; with multiple passes set `renderer.info.autoReset = false` and call `renderer.info.reset()` once per frame. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)
- A 230 m² baked apartment runs as a mobile demo at 70,000 polygons. — [three.js forum: interior virtual tour](https://discourse.threejs.org/t/interior-virtual-tour-demo-with-bananas/80292)
- The Forbidden City project cut draw calls by 66.5% and triangles by 57.1% by merging same-material geometry with `BatchedMesh`; total payload is about 13 MB (JS 0.96 MB, 0.28 MB gzipped; textures 10 MB). — [three.js forum: Forbidden City](https://discourse.threejs.org/t/procedurally-generated-forbidden-city-full-first-person-walkthrough-zero-external-3d-models/95838)
- Monitoring tools: drei ships `StatsGl` and `PerformanceMonitor`; `stats-gl` 4.2.3 is current; `r3f-perf` 7.2.3 was last published in 2024-11 with peers declared for R3F >=8. — [unpkg drei 10.7.9](https://unpkg.com/@react-three/drei@10.7.9/core/StatsGl.js); [registry stats-gl](https://registry.npmjs.org/stats-gl); [registry r3f-perf](https://registry.npmjs.org/r3f-perf)
- N8AO's `enableDebugMode()` exposes `lastTime`, the AO render time in ms (needs `EXT_disjoint_timer_query_webgl2`). — [N8AO README](https://github.com/N8python/n8ao)

#### Frame loop, DPR and adaptive quality

- `<Canvas frameloop="demand">` renders only when props change; mutated values need a manual `invalidate()`; drei's controls call it for you. — [R3F scaling performance](https://r3f.docs.pmnd.rs/advanced/scaling-performance)
- R3F's `performance` state has `current`, `min`, `max`, `debounce` and `regress()`; example values `min: 0.1`, `max: 1`, `debounce: 200`; set with `<Canvas performance={{ min: 0.5 }}>`. — [R3F scaling performance](https://r3f.docs.pmnd.rs/advanced/scaling-performance)
- drei `AdaptiveDpr` calls `setDpr( current * initialDpr )` whenever `performance.current` changes. — [drei AdaptiveDpr.js](https://unpkg.com/@react-three/drei@10.7.9/core/AdaptiveDpr.js)
- drei `PerformanceMonitor` defaults: `ms` 250, `iterations` 10, `threshold` 0.75, `flipflops` Infinity, `factor` 0.5, `step` 0.1; `bounds` is `(refreshrate) => [lower, upper]`, example `(refreshrate) => (refreshrate > 90 ? [50, 90] : [50, 60])`; callbacks `onIncline`, `onDecline`, `onChange`, `onFallback`. The docs' examples step DPR between 1, 1.5 and 2 or map the factor to 0.5 to 2. — [drei PerformanceMonitor docs](https://raw.githubusercontent.com/pmndrs/drei/master/docs/performances/performance-monitor.mdx)
- A production quality governor (Tutelia): one slow frame in ten (over 22 ms within a 2 s window) lowers the pixel ratio and can recover; two heavy windows in a row (median over 22 ms) or one frame over 45 ms drops a quality level; levels never step back up, to avoid visible flicker. Phones start on a light profile and computers pick a starting profile from the GPU name. — [three.js forum: Tutelia](https://discourse.threejs.org/t/tutelia-from-a-2d-floor-plan-to-a-3d-house-you-can-walk-through-in-the-browser/95545)
- The Forbidden City project automatically reduces shadow resolution and pixel ratio on mobile. — [three.js forum: Forbidden City](https://discourse.threejs.org/t/procedurally-generated-forbidden-city-full-first-person-walkthrough-zero-external-3d-models/95838)

#### Shader compile hitches

- "Every material or light that you put into the scene has to compile, every geometry you create will be processed"; toggle `visible` in preference to mounting and unmounting. — [R3F pitfalls](https://r3f.docs.pmnd.rs/advanced/pitfalls)
- Changing the number of active lights recompiled every material and froze Tutelia for about two seconds; their fix is a fixed light pool with intensity set to 0 for "off". — [three.js forum: Tutelia](https://discourse.threejs.org/t/tutelia-from-a-2d-floor-plan-to-a-3d-house-you-can-walk-through-in-the-browser/95545)
- `renderer.compileAsync( scene, camera, targetScene )` precompiles materials using `KHR_parallel_shader_compile` and resolves "when the given scene can be rendered without unnecessary stalling due to shader compilation"; lighting and environment must be configured before calling it. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)
- `renderer.initTexture( texture )` preloads a texture to avoid the decode and GPU upload lag on first render. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)
- Mounting or unmounting drei `SoftShadows` recompiles all shaders; changing N8AO quality or sample settings recompiles its shader. — [drei SoftShadows docs](https://raw.githubusercontent.com/pmndrs/drei/master/docs/shaders/soft-shadows.mdx); [N8AO README](https://github.com/N8python/n8ao)
- drei ships a `Preload` component (file present in 10.7.9). — [unpkg drei 10.7.9](https://unpkg.com/@react-three/drei@10.7.9/core/Preload.js)

#### Shadows, geometry and textures

- Static scenes can render shadow maps once: `shadowMap.autoUpdate = false`, `needsUpdate = true` (drei `BakeShadows` does exactly this). — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md); [drei BakeShadows.js](https://unpkg.com/@react-three/drei@10.7.9/core/BakeShadows.js)
- A 1024 × 1024 shadow map with `radius = 4` and VSM is the setting in the official FPS example. — [games_fps.html](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html)
- Share geometry and material instances; `useLoader` caches by URL; use `instancedMesh` for many copies; drei offers `Instances`, `Detailed` (LOD) and `Bvh`. — [R3F scaling performance](https://r3f.docs.pmnd.rs/advanced/scaling-performance); [unpkg drei 10.7.9](https://unpkg.com/@react-three/drei@10.7.9/core/Instances.js)
- Static meshes can be merged with `BufferGeometryUtils.mergeGeometries` after applying each mesh's world matrix. — [characterMovement.js](https://raw.githubusercontent.com/gkjohnson/three-mesh-bvh/master/example/characterMovement.js)
- In R3F, never `setState` inside `useFrame`; mutate refs, use `delta`, and allocate reusable vectors outside the loop to keep the garbage collector quiet. — [R3F pitfalls](https://r3f.docs.pmnd.rs/advanced/pitfalls)
- `KTX2Loader` loads KTX 2.0 containers with Basis Universal textures that are "quickly transcoded to a wide variety of GPU texture compression formats"; setup is `setTranscoderPath( ... )` then `detectSupport( renderer )` before loading; the WASM transcoder lives in `examples/jsm/libs/basis`. — [KTX2Loader docs](https://threejs.org/docs/pages/KTX2Loader.html.md)
- Texture file size grows steeply with resolution: one Poly Haven 1k JPG diffuse is about 0.9 MB while a 4k PNG roughness map is about 40 MB. — [Poly Haven files API](https://api.polyhaven.com/files/wood_floor_deck)
- N8AO `halfRes` gives a 2x to 4x speedup; its "Performance" mode targets mobile and low-end integrated GPUs; transparent objects are rendered twice. — [N8AO README](https://github.com/N8python/n8ao)
- A cube camera for reflections is kept cheap in Tutelia by using 256 px faces, rendering one face per frame, desktop only. — [three.js forum: Tutelia](https://discourse.threejs.org/t/tutelia-from-a-2d-floor-plan-to-a-3d-house-you-can-walk-through-in-the-browser/95545)
- `antialias` (MSAA) defaults to false and `powerPreference` to `'default'` in `WebGLRenderer`. — [WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html.md)

### Inferences
- Targets for a one-to-three-bedroom flat: under 150 draw calls and under 300k triangles on screen; texture memory under roughly 64 MB on phones (four or five 1k PBR sets), 2k only for the floor on desktop.
- Draw-call plan: merge all walls of one material into one mesh, all skirting into one, all frames into one; one mesh per floor material; ceilings merged; furniture merged per material or instanced per repeated part (chair legs, cabinet doors, handles). Keep the ceiling and each cutaway wall group separate only where they must be toggled.
- DPR: cap at 2 on desktop and 1.5 on phones at start; let the governor step down to 1 (and to 0.75 on very weak devices). Copy Tutelia's thresholds: frame over 22 ms is "slow", over 45 ms is "heavy", and never step quality back up within a session.
- Quality tiers, chosen at start from `pointer: coarse` / viewport size / `detect-gpu` tier and then only lowered:
  - High (laptop with discrete or recent integrated GPU): DPR up to 2, 2048 sun shadow baked once, N8AO Medium at half-res, SMAA or MSAA, env map 256.
  - Medium: DPR 1.5, 1024 shadow, N8AO Performance at half-res.
  - Low (mid-range phone): DPR 1 to 1.5, baked 1024 shadow or none, no post-processing (fake corner darkening with a vertex-colour or texture gradient at wall bases), no RectAreaLights, at most two real lights plus the environment.
- Frame loop: use `frameloop="demand"` in scroll mode and when idle (invalidate on scroll and on tween ticks) to save battery; switch to continuous rendering only while walk mode is active and input or velocity is non-zero.
- Avoid hitches at the scroll-to-walk switch: mount everything up front, keep the light count constant across modes, call `renderer.compileAsync(scene, camera)` behind the loading screen with the ceiling visible and effects enabled, and never mount post-processing or `SoftShadows` after the first frame.
- Textures: JPG or WebP at 1k is enough for walls and tiles; KTX2 (via `@gltf-transform/cli` or `ktx2-encoder` at build time) is worth it only if GPU memory on phones becomes a problem, since it adds a WASM transcoder and a build step.
- Clamp `delta` (0.05 s) so a compile hitch or tab switch cannot throw the player through a wall.

### Gaps
- No published frame-rate benchmarks for interior scenes on named mid-range phones were found; the tiers above are judgement built on two project write-ups.
- R3F's default `dpr` in 9.8.2 was not verified.
- `r3f-perf` compatibility with R3F 9 / React 19 was not verified (its last publish predates R3F 9).
- No source quantified KTX2 memory savings for this kind of scene.
- drei's `Merged` component was not found at `core/Merged.js` in 10.7.9 (404); its current location or name was not checked.

## 8. Reference implementations (real, linkable)

### Takeaway
There is no single open-source project that is a plan-driven apartment with scroll intro, first-person walking and collision. The useful references are the two official three.js first-person examples, the three-mesh-bvh character example, one MIT Sims-style house builder with walkthrough mode, two detailed forum write-ups (Tutelia and the procedural Forbidden City) and NYT's scroll-plus-free-movement camera toolkit.

### Cited Findings

| Project | Link | What it does | How it is built |
|---|---|---|---|
| three.js `games_fps` | [demo](https://threejs.org/examples/games_fps.html), [source](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/games_fps.html) | First-person walking with collision in a loaded level | `Octree.fromGraphNode` + `Capsule` (radius 0.35), `capsuleIntersect`, 5 sub-steps, delta clamp 0.05, FOV 70, near 0.1, hemisphere + directional light, VSM shadows, ACES. MIT (three.js) |
| three.js `misc_controls_pointerlock` | [demo](https://threejs.org/examples/misc_controls_pointerlock.html), [source](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/misc_controls_pointerlock.html) | Canonical click-to-play pointer-lock UX | `PointerLockControls`, blocker/instructions overlay, WASD + arrows, damping `10.0 * delta`, downward raycast for standing on boxes |
| three-mesh-bvh `characterMovement` | [source](https://raw.githubusercontent.com/gkjohnson/three-mesh-bvh/master/example/characterMovement.js) | Capsule character against arbitrary merged geometry | `mergeGeometries` + `MeshBVH` + `shapecast`, capsule radius 0.5, 5 sub-steps, gravity −30; camera collision is a TODO |
| threejs-sims-house-builder | [repo](https://github.com/ch-bas/threejs-sims-house-builder), [live](https://ch-bas.github.io/threejs-sims-house-builder/) | Browser house builder: 2D plan view, up to four floors, 181 furniture items, first-person walkthrough with touch thumb stick, cut-away walls in build view | MIT. Next.js 15, React 18, raw three.js, TypeScript. Furniture mesh builders in `components/room-organizer/three/builders/`. Search results describe the walkthrough as `PointerLockControls` + WASD at the active floor's eye height with Shift sprint (search snippet). |
| Tutelia | [forum post](https://discourse.threejs.org/t/tutelia-from-a-2d-floor-plan-to-a-3d-house-you-can-walk-through-in-the-browser/95545), [live example](https://tutelia.io/en/esempio) | Draw a 2D floor plan, walk the house in 3D on desktop or phone | Not stated as open source. three.js r185, `WebGLRenderer`. Walls are lines with thickness, rebuilt on each plan change, with joins, door and window openings. Real-time lighting, PCF shadows, GTAO, LUT. Frame-time quality governor. |
| Forbidden City 3D | [forum post](https://discourse.threejs.org/t/procedurally-generated-forbidden-city-full-first-person-walkthrough-zero-external-3d-models/95838), [repo](https://github.com/watsonbkeel/forbidden-city-3d), [live](https://tour.bkeel.com/gugong/) | Fully procedural first-person tour, metric 1:1, 41 enterable halls | MIT. three.js r162. Code-generated geometry, `BatchedMesh`, canvas-drawn textures, SSAO + bloom + FXAA, `Box3` colliders with sub-stepped movement, headless walk tests. |
| Interior virtual tour demo | [forum post](https://discourse.threejs.org/t/interior-virtual-tour-demo-with-bananas/80292), [live](https://vr-interior.oaksun.studio/) | Matterport-style click navigation through a baked 230 m² apartment, plus a free-walk mode | three.js + Astro, baked textures, 70,000 polygons, progressive texture loading, reduced-motion handling. No repo linked. |
| NYT three-story-controls | [repo](https://github.com/nytimes/three-story-controls), [scroll demo](https://nytimes.github.io/three-story-controls/examples/demos/scroll-controls), [free-move demo](https://nytimes.github.io/three-story-controls/examples/demos/freemove) | Camera toolkit with scroll-scrubbed, story-point and free-movement schemes on one rig | Apache-2.0. Needs three r129+ and gsap 3.6.1; examples use three 0.137. "Provided as-is". |
| pmndrs ecctrl | [repo](https://github.com/pmndrs/ecctrl) | Physics character, vehicle and drone controllers for R3F | Rapier rigid body with floating spring; v2.0.2; touch joystick in `ecctrl/input` |
| pmndrs BVHEcctrl | [repo](https://github.com/pmndrs/BVHEcctrl) | Character controller for R3F with no physics engine | three-mesh-bvh collision; `StaticCollider`; joystick; npm 0.0.18 (2025-08) |
| pmndrs viverse | [first-person tutorial](https://pmndrs.github.io/viverse/tutorials/first-person) | Ready-made first-person character for R3F | `SimpleCharacter`, `FirstPersonCharacterCameraBehavior`, `BvhPhysicsBody`, pointer-lock bindings |
| MeshWalk | [repo](https://github.com/yomotsu/meshwalk), [examples](https://yomotsu.github.io/meshwalk/examples/) | Octree-based character controller for third-person games | `World`, `StaticBody`, `CharacterController` (capsule), `ThirdPersonCameraControls` with sphere-sweep camera collision |
| Wall cutaway demo | [CodePen](https://codepen.io/boytchev/pen/xxMZzJx), [thread](https://discourse.threejs.org/t/is-it-possible-to-make-a-3d-wall-visible-only-from-one-side-in-three-js/57521) | Walls facing the camera hide or fade | Dot product of wall direction and camera direction |
| three.js progressive lightmap | [source](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/webgl_shadowmap_progressive.html) | Accumulates soft shadows and AO into a lightmap at runtime | `ProgressiveLightMap` addon, 8 jittered directional lights |
| react-fp-movement | [article](https://dev.to/jgcarrillo/create-a-first-person-movement-in-react-three-fiber-part-2-1jic), repo `jgcarrillo/react-fp-movement` | R3F first-person tutorial | 2022; `@react-three/cannon` (not Rapier) + drei `PointerLockControls`; camera copies the body position each frame; direction via `applyEuler(camera.rotation)`; FOV 50 |
| Bruno Simon, My Room in 3D | [repo](https://github.com/brunosimon/my-room-in-3d), [live](https://my-room-in-3d.vercel.app) | Stylised room scene, about 4.5k stars | Build details not stated on the repo page read |
| blueprint3d | [repo (fork)](https://github.com/omerg/blueprint3d) | 2D floor-plan editor with 3D interior view (search snippet) | three.js; old codebase; not opened |
| hofk SHOWROOM | [repo](https://github.com/hofk/SHOWROOM) | "Showrooms easy to generate from data of a construction drawing or dimensional sketch" (search snippet) | three.js; not opened |

- Additional facts on the references above come from the pages linked in each row. — [threejs-sims-house-builder](https://github.com/ch-bas/threejs-sims-house-builder); [Tutelia](https://discourse.threejs.org/t/tutelia-from-a-2d-floor-plan-to-a-3d-house-you-can-walk-through-in-the-browser/95545); [Forbidden City](https://discourse.threejs.org/t/procedurally-generated-forbidden-city-full-first-person-walkthrough-zero-external-3d-models/95838); [interior tour](https://discourse.threejs.org/t/interior-virtual-tour-demo-with-bananas/80292); [three-story-controls](https://github.com/nytimes/three-story-controls)

### Inferences
- Best code to read before writing the build prompt: `games_fps.html` for the movement loop and constants; `misc_controls_pointerlock.html` for the overlay UX; the Sims-style builder for plan-to-walls, code-built furniture, cutaway and touch controls in one MIT codebase; the Tutelia post for the quality governor and the fixed light pool; the Forbidden City repo for procedural textures, batching and automated walk tests.
- An automated "walk test" (drive the real controller along a route through every door and assert it never leaves the plan bounds or gets stuck) is a cheap, high-value acceptance test for an autonomous coding agent; the Forbidden City project uses exactly this.
- The pmndrs controllers are useful mainly as sources of default numbers (capsule 0.3 m, walk 2 to 3 m/s, joystick radius 50 px), not as dependencies.

### Gaps
- No open-source Matterport-like dollhouse-to-inside viewer for generated (non-photographic) geometry was found.
- No open-source real-estate viewer combining a scroll-driven intro with free walking was found.
- The Sims-style builder's three.js version, eye height, walk speed and collision method are not on its README; they would need a read of the source.
- The three-mesh-bvh demo page URL, the blueprint3d fork and hofk/SHOWROOM were not opened, so their current state is unverified.
- CodeSandbox examples (for instance pmndrs first-person sandboxes) were searched for but none was confirmed and linked.
