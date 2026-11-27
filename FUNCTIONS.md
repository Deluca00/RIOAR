# Function Reference — DATK_2027

This document lists the first-party functions, classes, and public factory APIs in the project and explains what each one does.

**Scope / exclusions**

- Included: `public/*.js`, `server.py`, `scripts/*.py`, `devices/*.py`, `convert_and_serve.py`, `read_step_assembly.py`, and `tests/*.mjs`.
- Excluded: third-party code under `public/vendor`, `.venv`, `node_modules`, and `.backups`.
- Functions marked **internal** are helpers used only inside their module. Functions returned by a `create…()` factory are listed as methods of that returned API.
- Event-listener arrow functions inside `app.js` are not separate named functions; their behavior is described under the relevant UI function where useful.

## Architecture at a glanc

| Area | File | Responsibility |
| --- | --- | --- |
| Main viewer | `public/app.js` | Three.js scene, CAD loading, selection, HUD, library, camera, wiring for gestures |
| Picking / exploded view | `public/interactions.js` | Raycast hover/lock and animated exploded assembly |
| Camera controls | `public/view-controls.js` | Focus, fly-to, pan, orbit, zoom |
| Part dragging | `public/part-grab.js` | Grab a part and move it on a camera-parallel plane |
| Object rotation | `public/object-rotation.js` | Rotate model/part around its geometry centre |
| Spawn scan | `public/scan-effect.js` | Bottom-up holographic reveal shader |
| X-ray | `public/xray-effect.js` | Transparent shells with glowing edge overlays |
| Gesture math | `public/gestures.js` | Landmark geometry and static gesture classification |
| Gesture state machine | `public/hand-controls.js` | Pinch/point/swipe interaction orchestration |
| Hand UI hit-testing | `public/hand-ui.js` | Map a hand cursor to clickable DOM controls |
| Air gestures | `public/air-gestures.js` | One/two-hand rotation, zoom, inertia, brake |
| MediaPipe integration | `public/hands.js` | Webcam, hand landmarker, overlay rendering |
| HTTP server | `server.py` | Static hosting, `/api/parts`, ZIP import API |
| CAD import | `scripts/import_step_to_library.py`, `scripts/import_zip_to_library.py` | STEP/STL → library manifest + STLs |
| IoT / AI demos | `devices/edge_ai_detector.py`, `devices/iot_gateway_simulator.py` | Anomaly detection and WebSocket telemetry |
| Legacy converters | `convert_and_serve.py`, `read_step_assembly.py` | Older STEP/XML conversion tooling |
| Automated tests | `tests/*.mjs` | Playwright end-to-end pipeline and gesture tests |

---

## Front-end JavaScript

### `public/app.js`

The application entry module. It creates the scene/renderer, loads the device library, handles selection/HUD/library UI, and connects all interaction modules.

| Function | Kind | What it does |
| --- | --- | --- |
| `setLoading({ visible, title, detail, completed, total })` | internal | Updates the CAD loading overlay: title, detail, count, percentage bar, and visibility. |
| `colorForPart(part, index)` | internal | Resolves a part colour from manifest RGB/number data, with per-joint defaults and index fallback. |
| `deviceAsset(device, path)` | internal | Resolves a relative asset path against the device manifest URL. |
| `disposeCurrentDevice()` | internal | Cancels scans, clears selection, stops camera motion, removes/disposes all robot meshes, and resets HUD tags and X-ray state. |
| `loadSTLPart(partData, index, unitScale, loadVersion)` | internal | Loads one STL, applies unit scaling and the manifest transform, creates its material, and returns the mesh (or `null` on error/stale load). |
| `loadDevice(device)` | **exported** | Loads a device manifest's parts, frames the camera, builds exploded/X-ray/HUD/pill controls, starts the scan, and remembers the last device. |
| `loadLibrary()` | **exported** | Fetches `library/index.json` and every device manifest, then restores the last-used device. |
| `toggleExplodedView()` | **exported** | Toggles the exploded view when no scan or part inspection is active. |
| `featuredMeshes(limit)` | internal | Returns the largest meshes (by bounding-box size), used for HUD tags and bottom pills. |
| `createHUDLeaderTags()` | internal | Creates clickable/ keyboard-accessible HUD hotspot tags for featured parts. |
| `updateLeaderLinesAndTags()` | internal | Projects part centres to screen space, positions tags, avoids overlap, and draws SVG leader lines (or the inspection leader). |
| `diagnosticFor(mesh)` | internal | Produces deterministic demo telemetry (temperature, vibration, confidence, warning, message) for a part. |
| `setDiagnostic(mesh)` | internal | Writes a part's demo diagnostic values into the CAD/spec panel. |
| `drawVibrationScope(time)` | internal | Draws the animated vibration oscilloscope waveform for the selected part. |
| `finishPartMotion()` | internal | Fast-forwards all GSAP position tweens so measurements/actions start from final positions. |
| `resizeViewport()` | internal | Resizes the renderer and updates camera aspect from the WebGL container rectangle. |
| `selectPart(mesh)` | internal | Enters part-inspection mode: isolates the part, fills the spec panel, starts diagnostics, focuses the camera, and triggers lock-on feedback. |
| `triggerSelectionFeedback(mesh)` | internal | Shows the screen-space lock pulse and emissive flash, then restores the correct material state (including X-ray base). |
| `clearSelection()` | internal | Leaves inspection mode, restores all parts/rings/tags, resets drag mode, and animates back to the saved overview camera. |
| `renderPartPills()` | internal | Rebuilds the bottom quick-select pill buttons for featured parts. |
| `renderLibrary()` | internal | Renders category filters, search results, device cards, active state, and click-to-load behavior. |
| `openLibrary()` | internal | Opens the device-library dialog, resets hand control, renders cards, and focuses search. |
| `closeLibrary()` | internal | Closes the library dialog and returns focus to the library button. |
| `setLibraryImportStatus(message, isError)` | internal | Shows ZIP-import progress/error text and toggles the error style. |
| `importLibraryZip(file)` | internal | Validates a ZIP (extension/size), uploads it to `/api/library/import-zip`, reloads the library, and loads the imported device. |
| `clearHoverHighlight()` | internal | Clears the shared picker's hover highlight. |
| `onHandTrackingResults(results, now)` | **exported** | Forwards MediaPipe results to the hand controller, suspending gestures while a pointer is down. |
| `animate(time)` | internal | Main render loop: updates hands, controls, picker, rings, HUD, scope, telemetry, and renders the scene. |

`app.js` also exports live bindings used by tests: `modelParts`, `camera`, `renderer`, `controls`, `robotGroup`, `picker`, `explodedView`, `toggleExplodedView`, `scan`, `view`, `handControls`, `onHandTrackingResults`, `selectedPartMesh`, `partGrab`, `objectRotation`, `xrayEffect`, `loadDevice`, `libraryDevices`, and `activeDevice`.

---

### `public/interactions.js`

#### `createPartPicker(camera, canvas, modelParts, canPick)`

Creates one shared raycast hover/lock pipeline for mouse and hand input. Returned methods:

| Method | What it does |
| --- | --- |
| `move(clientX, clientY)` | Converts client coordinates to normalized device coordinates and marks whether the pointer is inside the canvas. |
| `clear()` | Deactivates picking and clears the hover highlight unless a mesh is locked. |
| `update()` | Updates matrices, raycasts against visible parts allowed by `canPick`, and returns the hovered/locked mesh. |
| `lock(mesh)` | Locks the current interaction to a mesh (used while grabbing). |
| `unlock()` | Releases the lock and clears highlights. |
| `hovered` (getter) | Currently highlighted mesh, if any. |
| `intersection` (getter) | Latest raycast intersection (point, object, distance). |

Internal helpers: `highlight(mesh)` restores/sets emissive glow and cursor style; pointer events call `move`/`clear` automatically.

#### `createExplodedView(modelParts, onProgress)`

Precomputes an exploded position for every part from its geometry centre and animates between assembled/exploded states.

| Method | What it does |
| --- | --- |
| `toggleExplodedView()` | Flips state and GSAP-animates all parts to exploded/original positions, reporting progress and state. |
| `restorePositions(parts)` | Animates the given parts (or all) back to the position appropriate for the current exploded state. |
| `isExploded` (getter) | Current exploded state. |

---

### `public/view-controls.js`

#### `createViewControls(camera, controls, canvas)`

Camera movement shared by mouse buttons and gestures. Returned methods:

| Method | What it does |
| --- | --- |
| `stop()` | Kills the active camera transition. |
| `settleOrbit()` | Flushes residual OrbitControls damping without leaving damping disabled. |
| `freezeOrbit()` | Clears mouse inertia while preserving the current camera position/orientation at pickup time. |
| `moveTo(position, target, duration)` | GSAP-interpolates camera position and orbit target. |
| `focus(object, duration)` | Computes a bounding sphere, fits it to both FOV axes, adjusts near/far limits, then flies to it. |
| `panByPixels(dx, dy)` | Pans camera and target in the camera plane using a world-units-per-pixel conversion. |
| `rotateByPixels(dx, dy)` | Orbits around the target using spherical coordinates with polar clamping. |
| `zoomBy(scale)` | Scales the camera-to-target distance, clamped to min/max distance. |
| `animating` (getter) | `true` while a camera transition is running. |

It also stops camera animation whenever the user starts manual OrbitControls input.

---

### `public/part-grab.js`

#### `createPartGrab({ camera, controls, canvas, picker, canBegin, beforeBegin, onChange })`

Moves a part under the finger on a drag plane frozen at pickup depth.

| Method | What it does |
| --- | --- |
| `begin(point)` | Releases any prior grab, checks `canBegin`, raycasts, locks the part, disables orbit controls, and records plane/offset. |
| `move(point)` | Intersects the pointer ray with the frozen plane and moves the mesh in its parent's local space. |
| `release()` | Ends the grab, restores orbit control, unlocks the picker, notifies `onChange`, and returns the released mesh. |
| `mesh` (getter) | Currently grabbed mesh or `null`. |
| `moved` (getter) | Whether the part has moved since pickup. |

---

### `public/object-rotation.js`

#### `createObjectRotation({ camera, canvas, subject, canRotate, beforeRotate })`

Rotates the active subject around its geometry centre while keeping the camera still.

| Method | What it does |
| --- | --- |
| `remember(object, overwrite)` | Saves an object's original position/quaternion for later restoration. |
| `begin()` | Selects the current subject, checks `canRotate`, saves its pose, and computes the local pivot at its geometry centre. |
| `apply(delta)` | Applies a camera-relative quaternion delta around the pivot and corrects the object position so the pivot stays fixed. |
| `swipe(dx, dy)` | Converts screen-space swipe pixels into a yaw/pitch rotation delta. |
| `bounds()` | Projects the subject's world bounds centre to screen coordinates, used by air gestures for hand-position checks. |
| `restore(object)` | Restores the saved original position/quaternion. |
| `end()` | Clears the active rotation subject. |

---

### `public/scan-effect.js`

#### `createSpawnScan(onStateChange)`

Builds a shared world-Y shader uniform set and animates a bottom-up reveal.

| Method | What it does |
| --- | --- |
| `applyToMaterial(material)` | Patches a material's shader to discard fragments above the scan height and add a glowing scan edge. |
| `start(model)` | Measures model bounds, resets the scan height, enables clipping, and animates the reveal for 3 seconds. |
| `canPick(hit)` | Returns whether an intersection is below the current scan height (i.e. already revealed). |
| `cancel()` | Kills the scan animation, disables clipping, and reports the stopped state. |
| `uniforms` (property) | Shared `u_ScanHeight`, `u_ScanEnabled`, and `u_ScanWidth` uniform objects. |
| `running` (getter) | Whether a scan animation is active. |

---

### `public/xray-effect.js`

#### `createXRayEffect(parts)`

Switches CAD materials to a transparent holographic look with glowing edge overlays, then restores them exactly.

| Member | Kind | What it does |
| --- | --- | --- |
| `materials(mesh)` | internal | Normalizes a mesh's material or material array to an array. |
| `prepare(mesh)` | internal | Lazily creates X-ray edge geometry and saves original material properties. |
| `set(next)` | method | Enables/disables X-ray on all parts, including edge visibility, render order, transparency, depth write, and interaction emissive base. |
| `toggle()` | method | Flips X-ray state. |
| `enabled` (getter) | method | Whether X-ray mode is on. |

---

### `public/gestures.js`

| Function / class | What it does |
| --- | --- |
| `dist2D(a, b)` | 2D Euclidean distance between two landmarks. |
| `dist3D(a, b)` | 3D Euclidean distance, treating missing `z` as 0. |
| `handScale(lm)` | Wrist-to-middle-MCP distance used to normalize hand measurements (with epsilon). |
| `getOpenness(lm)` | Continuous hand openness from 0 (fist) to 1 (open), based on fingertip-to-wrist ratios. |
| `isPinching(lm)` | Returns `true` when thumb tip and index tip are close relative to hand scale. |
| `isPointing(lm)` | Returns `true` when the index is extended and middle/ring/pinky are curled (and not pinching). |
| `isFist(lm)` | Returns `true` when openness is below 0.18. |
| `getHandOrientation(lm)` | Returns approximate `roll` and `pitch` from wrist/middle landmarks. |
| `classifyGesture(lm)` | Classifies a hand as `PINCH`, `POINT`, `FIST`, `OPEN`, `NEUTRAL`, or `NONE`. |
| `GestureDebouncer(holdFrames)` | Class that requires a gesture to persist for N frames before accepting it. |
| `GestureDebouncer.reset()` | Clears current/candidate gesture and frame count. |
| `GestureDebouncer.update(rawGesture)` | Feeds a raw gesture and returns the stable debounced gesture. |

Also exports landmark-index constants (`WRIST`, `TIPS`, `PIPS`, `MCPS`, finger joints) and gesture-name constants (`GESTURE_OPEN`, `GESTURE_FIST`, `GESTURE_POINT`, `GESTURE_PINCH`, `GESTURE_NONE`).

---

### `public/hand-controls.js`

#### `createHandControls({ project, point, grab, inspect, rotation, rotate, zoom, status, clear, ui })`

The central gesture state machine for pointing, pinching, grabbing, tapping controls, and switching to air gestures.

| Method | What it does |
| --- | --- |
| `reset({ preserveInertia })` | Stops air gestures (unless preserving inertia), releases grabs, resets debounce/pointer state, and clears cursor/UI hover. |
| `update(results, now)` | Consumes MediaPipe landmarks, detects lost tracking, classifies gestures, debounces mode changes, drives UI hover/press, part grab/inspect, rotation, and status text. |
| `tick(dt)` | Advances air-gesture inertia/coasting. |
| `coasting` (getter) | Whether air rotation is currently coasting. |
| `mode` (getter) | Current gesture mode (`NONE`, `POINT`, `PINCH`, `SWIPE`, `DUAL`, `SUPPORT`, `BRAKE`). |
| `dragging` (getter) | Whether the current pinch is dragging a part. |

Internal helpers `stillClosed(hand)` (wider pinch-release threshold), plus the debounce/standby latch logic inside `update`, prevent flicker and accidental repeated button presses.

---

### `public/hand-ui.js`

#### `createHandUI(canvas)`

Maps a hand cursor to real DOM controls so HUD/panel buttons win over 3D meshes.

| Member | Kind | What it does |
| --- | --- | --- |
| `canUse(element)` | internal | Checks that an element is connected, enabled, not hidden/inert, and actually rendered. |
| `resolveAt(point)` | internal | Runs `document.elementFromPoint` and finds the closest interactive target. |
| `probe(point)` | method | Returns `{ element, blocked, enabled, label }`; visible UI regions block model interaction even when empty/disabled. |
| `clear()` | method | Removes the hand-hover class from the previously hovered control. |
| `hover(point)` | method | Probes a point and updates the hovered element/class. |
| `press(hit)` | method | Focuses and natively clicks an enabled control, adding a short `hand-clicked` visual state. |

---

### `public/air-gestures.js`

#### `createAirGestures({ project, rotation, zoom, status })`

Handles non-raycast air interaction: palm swipes, two-hand rotation/zoom, cupped-hand wrist rotation, braking, and inertia.

| Member | Kind | What it does |
| --- | --- | --- |
| `classify(hands)` | method | Classifies hands as `BRAKE`, `SUPPORT`, `DUAL`, `SWIPE`, or `null` based on openness, pointing, pinch, and screen position. |
| `update(hands, results, dt, mode)` | method | Tracks palm centres/orientation and applies rotation, two-hand zoom, wrist-based `SUPPORT` rotation, or brake behavior. |
| `stop()` | method | Clears tracking, velocity, coast, and ends object rotation. |
| `release()` | method | Releases tracking; if the hand was moving fast, starts 1.2 s of inertial coasting, otherwise stops. |
| `tick(dt)` | method | Applies decaying inertia and stops when velocity/coast is exhausted. |
| `coasting` (getter) | method | Whether inertial rotation is active. |
| `angleDelta(a, b)` | internal | Wraps an angle difference to the shortest signed interval. |
| `palm(hand)` | internal | Averages five palm landmarks into a screen-space centre point. |
| `orientation(hand, world)` | internal | Computes roll/pitch/yaw from screen or metric world landmarks. |

---

### `public/hands.js`

#### `class ARHandTracker`

MediaPipe HandLandmarker wrapper for webcam tracking and skeleton drawing.

| Method | What it does |
| --- | --- |
| `constructor(videoElement, canvasElement)` | Stores video/canvas/context and initializes tracking flags. |
| `initialize(onProgress)` | Loads the MediaPipe vision bundle, tries the GPU delegate, falls back to CPU, and returns `true` when ready. |
| `startCamera(onProgress)` | Requests a 1280×720 user-facing webcam stream, starts video playback, and begins the render loop. |
| `stopCamera()` | Stops the render loop and all camera tracks. |
| `onResults(callback)` | Registers the per-frame results callback. |
| `start(callback)` | Starts the per-frame landmarker loop, optionally replacing the callback. |
| `stop()` | Stops the RAF loop and clears the overlay canvas. |
| `renderLoop()` | Detects hands on each new video frame, draws the overlay, and invokes the result callback. |
| `projectLandmark(point)` | Maps normalized video landmarks to overlay-canvas pixels using cover scaling. |
| `drawOverlay(detections)` | Draws optional passthrough video, hand bones, joint dots, tips, and glow colors. |

Also exports `HAND_CONNECTIONS`, the landmark bone-pair table.

---

## Back-end Python

### `server.py`

| Function / method | What it does |
| --- | --- |
| `ARDigitalTwinServer.__init__(...)` | Initializes the static-file request handler rooted at `public/`. |
| `end_headers()` | Adds permissive CORS and disables caching for development. |
| `send_json(status, payload)` | Sends a UTF-8 JSON response with the correct content type/length. |
| `do_POST()` | Implements `POST /api/library/import-zip`: validates size/extension, saves the upload temporarily, runs `import_zip_to_library.py`, and returns the device ID/path/format. |
| `do_GET()` | Handles DevTools probes, serves `GET /api/parts` metadata for `assembly.json`, and otherwise delegates to static file serving. |
| `run_server()` | Starts a threaded HTTP server on port 8000 with reusable address. |

### `scripts/import_step_to_library.py`

| Function | What it does |
| --- | --- |
| `slug(value)` | Converts a name to a safe lowercase hyphenated identifier. |
| `label_name(label)` | Reads a STEP/XCAF label's name attribute as a string. |
| `leaf_labels(shape_tool, label)` | Recursively yields leaf labels and shapes from a STEP assembly. |
| `write_stl(shape, destination, deflection)` | Meshes a shape and writes a binary STL. |
| `write_placeholder_thumbnail(destination, name, subtitle)` | Writes a valid generated `thumbnail.svg` card when no archive image exists. |
| `register_device(device_id)` | Adds/replaces the device entry in `public/library/index.json`. |
| `import_step(step_file, device_id, name, category, thumbnail, deflection, replace, source_location)` | Reads a STEP assembly, exports each leaf occurrence as an STL, builds `manifest.json`, copies an optional thumbnail, registers the device, and returns its folder. |
| `main()` | CLI entry point: parses STEP import arguments and runs `import_step`. |

### `scripts/import_zip_to_library.py`

| Function | What it does |
| --- | --- |
| `safe_extract(archive_path, destination)` | Safely extracts regular files from a ZIP, rejecting Zip Slip, symlinks, non-ZIP input, and archives over 500 MB unpacked. |
| `unique_device_id(preferred)` | Generates a unique library folder ID by slugging and adding numeric suffixes. |
| `import_stl_files(stl_files, device_id, name, thumbnail, archive_name)` | Copies STLs into a new library device, builds part metadata/manifest, adds a placeholder thumbnail, and registers the device. |
| `import_zip(archive_path, name)` | Extracts a ZIP, prefers the largest STEP file (if present) for assembly import, otherwise imports all STLs, and returns `(device_id, path, format)`. |
| `main()` | CLI entry point: parses the archive/name args, imports, and prints a JSON result. |

### `devices/edge_ai_detector.py`

| Function / method | What it does |
| --- | --- |
| `RobotAnomalyDetector.__init__()` | Defines nominal sensor limits and trains an Isolation Forest on synthetic normal temperature/vibration/current data. |
| `RobotAnomalyDetector.evaluate(joint_id, temp, vib_rms, current)` | Scores one telemetry sample, applies hard thresholds, classifies severity/fault type, and returns a diagnostic report. |

### `devices/iot_gateway_simulator.py`

| Function / method | What it does |
| --- | --- |
| `IoTGatewaySimulator.__init__(ws_uri, mode, fault_joint)` | Stores connection/fault settings and creates the anomaly detector. |
| `IoTGatewaySimulator.get_telemetry_frame()` | Advances simulated time, generates joint angles/sensor values, injects the selected fault mode, runs AI evaluation, and returns a telemetry payload. |
| `IoTGatewaySimulator.run()` | Connects to the telemetry WebSocket, listens for `set_mode` commands, and streams frames at 10 Hz with reconnect logic. |
| `listener()` (nested) | Reads WebSocket commands and switches simulator mode/target joint. |
| `main()` | CLI entry point: parses URI/mode/joint and runs the simulator asynchronously. |

### `convert_and_serve.py`

Legacy XML/STEP conversion server kept alongside the newer library importer.

| Function / method | What it does |
| --- | --- |
| `parse_xml_and_convert(xml_path, source_dir, out_dir)` | Parses a Simscape XML assembly, reads referenced STEP parts, converts them to STLs, and writes `assembly.json`. |
| `CustomHTTPRequestHandler.do_GET()` | Serves per-part `GET /api/parts/<name>` metadata and otherwise delegates to `ARDigitalTwinServer`. |
| `CustomHTTPRequestHandler.do_POST()` | Handles `POST /upload` for STEP or ZIP/XML packages, converts geometry, and writes `assembly.json`. |
| `start_server()` | Starts the legacy single-threaded conversion server on the configured port. |

`convert_and_serve.py`'s `__main__` block parses `--source`, `--serve-only`, and `--port`, optionally converts the configured XML, then starts the server.

### `read_step_assembly.py`

| Function | What it does |
| --- | --- |
| `main()` | CLI utility that opens a STEP file with OCP, transfers roots, and prints shape count/type diagnostics. |

---

## Automated tests

| File / function | What it verifies |
| --- | --- |
| `tests/pipeline.mjs` (top-level script) | Starts the Python server, launches headless Edge via Playwright, and runs the full pipeline: 5-part/metre loading, single hover, exploded view, scan shader pixels, X-ray restore, selection/isolate, mobile fit, library, inspection, grab, air rotation, hand UI, camera denial, missing STL, and failed API recovery. |
| `testInspection(page)` (`tests/inspection.mjs`) | Inspection layout, wheel zoom, mobile stacking, exploded positions/restoration, camera/gesture behavior, and two-hand zoom. |
| `testGrab(page)` (`tests/grab.mjs`) | Mouse/hand part dragging, drop behavior, lost-tracking safety, original-position restoration, and transformed-part pickup accuracy. |
| `testAirRotation(page)` (`tests/air-rotation.mjs`) | Air swipe rotation, inertia decay, dual-hand rotation, brake stop, cupped-hand wrist rotation around the geometry centre, and pose restoration. |
| `testAirDepth()` (`tests/air-depth.mjs`) | Unit-level frame-rate independence of swipe plus fling travel. |
| `testHandUI(page)` (`tests/hand-ui.mjs`) | Hand hover/click on HUD buttons, scanning-state UI access, help dialog, and zoom controls. |
| `testLibrary(page)` (`tests/library.mjs`) | Device-library opening/search/category selection, loading an alternate device, and closing behavior. |

**Run the suite**

```powershell
node tests/pipeline.mjs
```

The test runner starts its own server unless `TEST_URL` is set and writes screenshots to `test-results/`.
