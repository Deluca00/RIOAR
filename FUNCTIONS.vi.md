# Tham chiếu hàm — DATK_2027

Tài liệu này liệt kê các hàm, lớp và API factory công khai do chính dự án viết, đồng thời giải thích chức năng của từng thành phần.

**Phạm vi / loại trừ**

- Bao gồm: `public/*.js`, `server.py`, `scripts/*.py`, `devices/*.py`, `convert_and_serve.py`, `read_step_assembly.py` và `tests/*.mjs`.
- Loại trừ: mã bên thứ ba trong `public/vendor`, `.venv`, `node_modules` và `.backups`.
- Các hàm được đánh dấu **nội bộ** là trợ giúp chỉ dùng bên trong module của nó. Các hàm được trả về bởi factory `create…()` được liệt kê dưới dạng phương thức của API được trả về.
- Các hàm mũi tên xử lý sự kiện bên trong `app.js` không phải là hàm có tên riêng; hành vi của chúng được mô tả trong hàm giao diện liên quan khi cần.

## Kiến trúc tổng quan

| Khu vực | Tệp | Trách nhiệm |
| --- | --- | --- |
| Trình xem chính | `public/app.js` | Cảnh Three.js, tải CAD, chọn linh kiện, HUD, thư viện, camera, kết nối các module tương tác |
| Chọn / xem tách rời | `public/interactions.js` | Raycast để hover/khóa và hoạt ảnh tách cụm lắp ráp |
| Điều khiển camera | `public/view-controls.js` | Lấy nét, bay tới, pan, orbit, zoom |
| Kéo linh kiện | `public/part-grab.js` | Cầm linh kiện và di chuyển trên mặt phẳng song song với camera |
| Xoay vật thể | `public/object-rotation.js` | Xoay model/linh kiện quanh tâm hình học của nó |
| Hiệu ứng quét | `public/scan-effect.js` | Shader hé lộ ảnh ba chiều từ dưới lên |
| X-ray | `public/xray-effect.js` | Vỏ trong suốt kèm viền phát sáng |
| Tính toán cử chỉ | `public/gestures.js` | Hình học landmark và phân loại cử chỉ tĩnh |
| Máy trạng thái cử chỉ | `public/hand-controls.js` | Điều phối tương tác chụm/trỏ/vuốt |
| Hit-test UI bằng tay | `public/hand-ui.js` | Ánh xạ con trỏ tay sang các điều khiển DOM có thể bấm |
| Cử chỉ không gian | `public/air-gestures.js` | Xoay một/hai tay, zoom, quán tính, phanh |
| Tích hợp MediaPipe | `public/hands.js` | Webcam, nhận diện landmark bàn tay, vẽ lớp phủ |
| Máy chủ HTTP | `server.py` | Phục vụ tệp tĩnh, `/api/parts`, API nhập ZIP |
| Nhập CAD | `scripts/import_step_to_library.py`, `scripts/import_zip_to_library.py` | STEP/STL → manifest thư viện + các tệp STL |
| Demo IoT / AI | `devices/edge_ai_detector.py`, `devices/iot_gateway_simulator.py` | Phát hiện bất thường và telemetry qua WebSocket |
| Công cụ chuyển đổi cũ | `convert_and_serve.py`, `read_step_assembly.py` | Công cụ chuyển đổi STEP/XML trước đây |
| Kiểm thử tự động | `tests/*.mjs` | Kiểm thử pipeline đầu-cuối và cử chỉ bằng Playwright |

---

## JavaScript phía giao diện

### `public/app.js`

Module khởi động ứng dụng. Nó tạo cảnh/renderer, tải thư viện thiết bị, xử lý giao diện chọn linh kiện/HUD/thư viện và kết nối tất cả module tương tác.

| Hàm | Loại | Chức năng |
| --- | --- | --- |
| `setLoading({ visible, title, detail, completed, total })` | nội bộ | Cập nhật lớp phủ tải CAD: tiêu đề, mô tả, số lượng, thanh phần trăm và trạng thái hiển thị. |
| `colorForPart(part, index)` | nội bộ | Xác định màu linh kiện từ dữ liệu RGB/số trong manifest, với màu mặc định theo khớp và dự phòng theo chỉ số. |
| `deviceAsset(device, path)` | nội bộ | Phân giải đường dẫn tài nguyên tương đối dựa trên URL manifest của thiết bị. |
| `disposeCurrentDevice()` | nội bộ | Hủy quét, xóa vùng chọn, dừng chuyển động camera, gỡ/giải phóng toàn bộ mesh robot, đặt lại thẻ HUD và trạng thái X-ray. |
| `loadSTLPart(partData, index, unitScale, loadVersion)` | nội bộ | Tải một STL, áp dụng tỉ lệ đơn vị và phép biến đổi trong manifest, tạo vật liệu và trả về mesh (hoặc `null` khi lỗi/tải cũ). |
| `loadDevice(device)` | **được export** | Tải các linh kiện trong manifest, căn khung camera, tạo điều khiển tách cụm/X-ray/HUD/pill, bắt đầu quét và ghi nhớ thiết bị gần nhất. |
| `loadLibrary()` | **được export** | Tải `library/index.json` và manifest của mọi thiết bị, sau đó khôi phục thiết bị được dùng gần nhất. |
| `toggleExplodedView()` | **được export** | Bật/tắt chế độ tách cụm khi không có quét hoặc kiểm tra linh kiện đang hoạt động. |
| `featuredMeshes(limit)` | nội bộ | Trả về các mesh lớn nhất (theo kích thước hộp bao), dùng cho thẻ HUD và các nút pill bên dưới. |
| `createHUDLeaderTags()` | nội bộ | Tạo các thẻ hotspot HUD có thể bấm và truy cập bằng bàn phím cho những linh kiện nổi bật. |
| `updateLeaderLinesAndTags()` | nội bộ | Chiếu tâm linh kiện lên màn hình, định vị thẻ, tránh chồng lấn và vẽ đường dẫn SVG (hoặc đường dẫn khi kiểm tra). |
| `diagnosticFor(mesh)` | nội bộ | Tạo dữ liệu telemetry demo ổn định (nhiệt độ, rung, độ tin cậy, cảnh báo, thông điệp) cho một linh kiện. |
| `setDiagnostic(mesh)` | nội bộ | Ghi các giá trị chẩn đoán demo của linh kiện vào panel CAD/thông số. |
| `drawVibrationScope(time)` | nội bộ | Vẽ dạng sóng dao động ký rung động động cho linh kiện đang chọn. |
| `finishPartMotion()` | nội bộ | Tua nhanh mọi tween vị trí GSAP để phép đo/hành động bắt đầu từ vị trí cuối. |
| `resizeViewport()` | nội bộ | Đổi kích thước renderer và cập nhật tỉ lệ khung hình camera theo hình chữ nhật của vùng chứa WebGL. |
| `selectPart(mesh)` | nội bộ | Vào chế độ kiểm tra linh kiện: cô lập linh kiện, điền panel thông số, khởi động chẩn đoán, lấy nét camera và kích hoạt phản hồi khóa mục tiêu. |
| `triggerSelectionFeedback(mesh)` | nội bộ | Hiển thị xung khóa trên màn hình và nháy emissive, sau đó khôi phục đúng trạng thái vật liệu (kể cả nền X-ray). |
| `clearSelection()` | nội bộ | Thoát chế độ kiểm tra, khôi phục toàn bộ linh kiện/vòng/thẻ, đặt lại chế độ kéo và chuyển camera về góc tổng quan đã lưu. |
| `renderPartPills()` | nội bộ | Dựng lại các nút pill chọn nhanh bên dưới cho những linh kiện nổi bật. |
| `renderLibrary()` | nội bộ | Hiển thị bộ lọc danh mục, kết quả tìm kiếm, thẻ thiết bị, trạng thái đang dùng và hành vi bấm để tải. |
| `openLibrary()` | nội bộ | Mở hộp thoại thư viện thiết bị, đặt lại điều khiển tay, hiển thị thẻ và lấy nét ô tìm kiếm. |
| `closeLibrary()` | nội bộ | Đóng hộp thoại thư viện và trả tiêu điểm về nút thư viện. |
| `setLibraryImportStatus(message, isError)` | nội bộ | Hiển thị văn bản tiến trình/lỗi khi nhập ZIP và bật/tắt kiểu lỗi. |
| `importLibraryZip(file)` | nội bộ | Kiểm tra ZIP (phần mở rộng/kích thước), tải lên `/api/library/import-zip`, tải lại thư viện và mở thiết bị vừa nhập. |
| `clearHoverHighlight()` | nội bộ | Xóa phần tô sáng hover của trình chọn dùng chung. |
| `onHandTrackingResults(results, now)` | **được export** | Chuyển kết quả MediaPipe tới bộ điều khiển tay, tạm dừng cử chỉ khi con trỏ đang được nhấn. |
| `animate(time)` | nội bộ | Vòng lặp render chính: cập nhật tay, điều khiển, trình chọn, vòng trang trí, HUD, dao động ký, telemetry và render cảnh. |

`app.js` cũng export các live binding được kiểm thử sử dụng: `modelParts`, `camera`, `renderer`, `controls`, `robotGroup`, `picker`, `explodedView`, `toggleExplodedView`, `scan`, `view`, `handControls`, `onHandTrackingResults`, `selectedPartMesh`, `partGrab`, `objectRotation`, `xrayEffect`, `loadDevice`, `libraryDevices` và `activeDevice`.

---

### `public/interactions.js`

#### `createPartPicker(camera, canvas, modelParts, canPick)`

Tạo một pipeline raycast hover/khóa dùng chung cho chuột và tay. Các phương thức được trả về:

| Phương thức | Chức năng |
| --- | --- |
| `move(clientX, clientY)` | Chuyển tọa độ client sang tọa độ thiết bị chuẩn hóa và đánh dấu con trỏ có nằm trong canvas hay không. |
| `clear()` | Tắt chế độ chọn và xóa tô sáng hover trừ khi một mesh đang bị khóa. |
| `update()` | Cập nhật ma trận, raycast vào các linh kiện hiển thị được `canPick` cho phép và trả về mesh đang hover/bị khóa. |
| `lock(mesh)` | Khóa tương tác hiện tại vào một mesh (dùng khi đang kéo). |
| `unlock()` | Giải phóng khóa và xóa tô sáng. |
| `hovered` (getter) | Mesh hiện đang được tô sáng, nếu có. |
| `intersection` (getter) | Giao điểm raycast mới nhất (điểm, đối tượng, khoảng cách). |

Trợ giúp nội bộ: `highlight(mesh)` khôi phục/đặt độ phát sáng emissive và kiểu con trỏ; các sự kiện con trỏ tự động gọi `move`/`clear`.

#### `createExplodedView(modelParts, onProgress)`

Tính trước vị trí tách cụm cho từng linh kiện từ tâm hình học và tạo hoạt ảnh giữa trạng thái lắp ráp/tách cụm.

| Phương thức | Chức năng |
| --- | --- |
| `toggleExplodedView()` | Đảo trạng thái và dùng GSAP tạo hoạt ảnh cho mọi linh kiện tới vị trí tách cụm/gốc, báo tiến trình và trạng thái. |
| `restorePositions(parts)` | Tạo hoạt ảnh đưa các linh kiện được chỉ định (hoặc tất cả) về vị trí phù hợp với trạng thái tách cụm hiện tại. |
| `isExploded` (getter) | Trạng thái tách cụm hiện tại. |

---

### `public/view-controls.js`

#### `createViewControls(camera, controls, canvas)`

Chuyển động camera dùng chung cho nút chuột và cử chỉ. Các phương thức được trả về:

| Phương thức | Chức năng |
| --- | --- |
| `stop()` | Dừng chuyển động camera đang chạy. |
| `settleOrbit()` | Xả độ giảm chấn còn lại của OrbitControls mà không để damping bị tắt. |
| `freezeOrbit()` | Xóa quán tính chuột nhưng giữ nguyên vị trí/hướng camera tại thời điểm bắt đầu. |
| `moveTo(position, target, duration)` | Nội suy vị trí camera và điểm nhìn orbit bằng GSAP. |
| `focus(object, duration)` | Tính hình cầu bao, khớp vào cả hai trục FOV, điều chỉnh giới hạn near/far rồi bay tới đó. |
| `panByPixels(dx, dy)` | Pan camera và điểm nhìn trong mặt phẳng camera bằng quy đổi đơn vị thế giới trên pixel. |
| `rotateByPixels(dx, dy)` | Orbit quanh điểm nhìn bằng tọa độ cầu với giới hạn góc cực. |
| `zoomBy(scale)` | Nhân khoảng cách camera–điểm nhìn, giới hạn trong khoảng cách nhỏ nhất/lớn nhất. |
| `animating` (getter) | `true` khi chuyển động camera đang chạy. |

Module cũng dừng hoạt ảnh camera bất cứ khi nào người dùng bắt đầu nhập liệu OrbitControls thủ công.

---

### `public/part-grab.js`

#### `createPartGrab({ camera, controls, canvas, picker, canBegin, beforeBegin, onChange })`

Di chuyển linh kiện theo ngón tay trên mặt phẳng kéo được cố định tại độ sâu lúc bắt đầu.

| Phương thức | Chức năng |
| --- | --- |
| `begin(point)` | Giải phóng lần kéo trước, kiểm tra `canBegin`, raycast, khóa linh kiện, tắt điều khiển orbit và ghi lại mặt phẳng/độ lệch. |
| `move(point)` | Giao tia con trỏ với mặt phẳng đã cố định và di chuyển mesh trong không gian cục bộ của đối tượng cha. |
| `release()` | Kết thúc kéo, khôi phục điều khiển orbit, mở khóa trình chọn, gọi `onChange` và trả về mesh vừa thả. |
| `mesh` (getter) | Mesh đang được kéo hoặc `null`. |
| `moved` (getter) | Linh kiện đã di chuyển kể từ lúc bắt đầu hay chưa. |

---

### `public/object-rotation.js`

#### `createObjectRotation({ camera, canvas, subject, canRotate, beforeRotate })`

Xoay đối tượng đang hoạt động quanh tâm hình học trong khi giữ camera đứng yên.

| Phương thức | Chức năng |
| --- | --- |
| `remember(object, overwrite)` | Lưu vị trí/quaternion gốc của đối tượng để khôi phục sau này. |
| `begin()` | Chọn đối tượng hiện tại, kiểm tra `canRotate`, lưu tư thế và tính điểm xoay cục bộ tại tâm hình học. |
| `apply(delta)` | Áp dụng delta quaternion tương đối theo camera quanh điểm xoay và hiệu chỉnh vị trí để điểm xoay đứng yên. |
| `swipe(dx, dy)` | Chuyển pixel vuốt trên màn hình thành delta xoay yaw/pitch. |
| `bounds()` | Chiếu tâm hộp bao thế giới của đối tượng lên tọa độ màn hình; cử chỉ không gian dùng để kiểm tra vị trí tay. |
| `restore(object)` | Khôi phục vị trí/quaternion gốc đã lưu. |
| `end()` | Xóa đối tượng xoay đang hoạt động. |

---

### `public/scan-effect.js`

#### `createSpawnScan(onStateChange)`

Tạo bộ uniform shader dùng chung theo trục Y thế giới và tạo hoạt ảnh hé lộ từ dưới lên.

| Phương thức | Chức năng |
| --- | --- |
| `applyToMaterial(material)` | Vá shader của vật liệu để loại bỏ fragment nằm trên độ cao quét và thêm viền quét phát sáng. |
| `start(model)` | Đo hộp bao model, đặt lại độ cao quét, bật cắt và tạo hoạt ảnh hé lộ trong 3 giây. |
| `canPick(hit)` | Trả về giao điểm có nằm dưới độ cao quét hiện tại (tức đã được hé lộ) hay không. |
| `cancel()` | Dừng hoạt ảnh quét, tắt cắt và báo trạng thái đã dừng. |
| `uniforms` (thuộc tính) | Các đối tượng uniform dùng chung `u_ScanHeight`, `u_ScanEnabled` và `u_ScanWidth`. |
| `running` (getter) | Hoạt ảnh quét có đang chạy hay không. |

---

### `public/xray-effect.js`

#### `createXRayEffect(parts)`

Chuyển vật liệu CAD sang vẻ ngoài ba chiều trong suốt với viền phát sáng, sau đó khôi phục chính xác như ban đầu.

| Thành phần | Loại | Chức năng |
| --- | --- | --- |
| `materials(mesh)` | nội bộ | Chuẩn hóa vật liệu đơn hoặc mảng vật liệu của mesh thành một mảng. |
| `prepare(mesh)` | nội bộ | Tạo hình học viền X-ray khi cần và lưu thuộc tính vật liệu gốc. |
| `set(next)` | phương thức | Bật/tắt X-ray cho mọi linh kiện, gồm hiển thị viền, thứ tự render, độ trong suốt, ghi độ sâu và nền emissive khi tương tác. |
| `toggle()` | phương thức | Đảo trạng thái X-ray. |
| `enabled` (getter) | phương thức | Chế độ X-ray có đang bật hay không. |

---

### `public/gestures.js`

| Hàm / lớp | Chức năng |
| --- | --- |
| `dist2D(a, b)` | Khoảng cách Euclid 2D giữa hai landmark. |
| `dist3D(a, b)` | Khoảng cách Euclid 3D, coi `z` bị thiếu là 0. |
| `handScale(lm)` | Khoảng cách cổ tay–đốt middle-MCP dùng để chuẩn hóa số đo bàn tay (có epsilon). |
| `getOpenness(lm)` | Độ mở bàn tay liên tục từ 0 (nắm chặt) đến 1 (mở rộng), dựa trên tỉ lệ đầu ngón tay–cổ tay. |
| `isPinching(lm)` | Trả về `true` khi đầu ngón cái và đầu ngón trỏ gần nhau so với tỉ lệ bàn tay. |
| `isPointing(lm)` | Trả về `true` khi ngón trỏ duỗi thẳng còn ngón giữa/áp út/gút cong lại (và không chụm). |
| `isFist(lm)` | Trả về `true` khi độ mở nhỏ hơn 0.18. |
| `getHandOrientation(lm)` | Trả về `roll` và `pitch` gần đúng từ landmark cổ tay/ngón giữa. |
| `classifyGesture(lm)` | Phân loại bàn tay là `PINCH`, `POINT`, `FIST`, `OPEN`, `NEUTRAL` hoặc `NONE`. |
| `GestureDebouncer(holdFrames)` | Lớp yêu cầu một cử chỉ phải giữ ổn định N khung hình trước khi chấp nhận. |
| `GestureDebouncer.reset()` | Xóa cử chỉ hiện tại/ứng viên và số khung hình đếm. |
| `GestureDebouncer.update(rawGesture)` | Nhận cử chỉ thô và trả về cử chỉ ổn định sau debounce. |

Module cũng export các hằng số chỉ số landmark (`WRIST`, `TIPS`, `PIPS`, `MCPS`, các khớp ngón tay) và hằng số tên cử chỉ (`GESTURE_OPEN`, `GESTURE_FIST`, `GESTURE_POINT`, `GESTURE_PINCH`, `GESTURE_NONE`).

---

### `public/hand-controls.js`

#### `createHandControls({ project, point, grab, inspect, rotation, rotate, zoom, status, clear, ui })`

Máy trạng thái cử chỉ trung tâm cho trỏ, chụm, kéo, bấm điều khiển và chuyển sang cử chỉ không gian.

| Phương thức | Chức năng |
| --- | --- |
| `reset({ preserveInertia })` | Dừng cử chỉ không gian (trừ khi giữ quán tính), giải phóng thao tác kéo, đặt lại debounce/trạng thái con trỏ và xóa hover con trỏ/UI. |
| `update(results, now)` | Nhận landmark MediaPipe, phát hiện mất dấu tay, phân loại cử chỉ, debounce thay đổi chế độ, điều khiển hover/bấm UI, kéo/kiểm tra linh kiện, xoay và cập nhật văn bản trạng thái. |
| `tick(dt)` | Tiến trình quán tính/trôi của cử chỉ không gian. |
| `coasting` (getter) | Xoay không gian có đang trôi theo quán tính hay không. |
| `mode` (getter) | Chế độ cử chỉ hiện tại (`NONE`, `POINT`, `PINCH`, `SWIPE`, `DUAL`, `SUPPORT`, `BRAKE`). |
| `dragging` (getter) | Thao tác chụm hiện tại có đang kéo linh kiện hay không. |

Trợ giúp nội bộ `stillClosed(hand)` (ngưỡng thả chụm rộng hơn), cùng logic debounce/latch bên trong `update`, giúp tránh nhấp nháy và bấm nút lặp ngoài ý muốn.

---

### `public/hand-ui.js`

#### `createHandUI(canvas)`

Ánh xạ con trỏ tay sang điều khiển DOM thật để nút HUD/panel luôn được ưu tiên hơn mesh 3D phía sau.

| Thành phần | Loại | Chức năng |
| --- | --- | --- |
| `canUse(element)` | nội bộ | Kiểm tra phần tử có còn kết nối, đang bật, không bị ẩn/inert và thực sự được render hay không. |
| `resolveAt(point)` | nội bộ | Gọi `document.elementFromPoint` và tìm phần tử tương tác gần nhất. |
| `probe(point)` | phương thức | Trả về `{ element, blocked, enabled, label }`; vùng UI hiển thị sẽ chặn tương tác model kể cả khi trống/bị tắt. |
| `clear()` | phương thức | Gỡ lớp hand-hover khỏi điều khiển vừa được hover. |
| `hover(point)` | phương thức | Dò một điểm và cập nhật phần tử/lớp đang hover. |
| `press(hit)` | phương thức | Lấy nét và bấm native vào điều khiển đang bật, thêm trạng thái hình ảnh `hand-clicked` trong thời gian ngắn. |

---

### `public/air-gestures.js`

#### `createAirGestures({ project, rotation, zoom, status })`

Xử lý tương tác không gian không dùng raycast: vuốt lòng bàn tay, xoay/zoom bằng hai tay, xoay cổ tay khi tay khum, phanh và quán tính.

| Thành phần | Loại | Chức năng |
| --- | --- | --- |
| `classify(hands)` | phương thức | Phân loại bàn tay là `BRAKE`, `SUPPORT`, `DUAL`, `SWIPE` hoặc `null` dựa trên độ mở, tư thế trỏ, chụm và vị trí trên màn hình. |
| `update(hands, results, dt, mode)` | phương thức | Theo dõi tâm/hướng lòng bàn tay và áp dụng xoay, zoom hai tay, xoay cổ tay ở chế độ `SUPPORT`, hoặc hành vi phanh. |
| `stop()` | phương thức | Xóa theo dõi, vận tốc, trạng thái trôi và kết thúc xoay vật thể. |
| `release()` | phương thức | Giải phóng theo dõi; nếu tay đang di chuyển nhanh, bắt đầu trôi theo quán tính 1,2 giây, ngược lại thì dừng. |
| `tick(dt)` | phương thức | Áp dụng quán tính giảm dần và dừng khi vận tốc/thời gian trôi hết. |
| `coasting` (getter) | phương thức | Xoay theo quán tính có đang hoạt động hay không. |
| `angleDelta(a, b)` | nội bộ | Chuẩn hóa hiệu hai góc về khoảng có dấu ngắn nhất. |
| `palm(hand)` | nội bộ | Lấy trung bình năm landmark lòng bàn tay thành một điểm trung tâm trên màn hình. |
| `orientation(hand, world)` | nội bộ | Tính roll/pitch/yaw từ landmark màn hình hoặc landmark thế giới có đơn vị mét. |

---

### `public/hands.js`

#### `class ARHandTracker`

Lớp bao MediaPipe HandLandmarker cho theo dõi webcam và vẽ bộ xương bàn tay.

| Phương thức | Chức năng |
| --- | --- |
| `constructor(videoElement, canvasElement)` | Lưu video/canvas/context và khởi tạo các cờ theo dõi. |
| `initialize(onProgress)` | Tải gói MediaPipe vision, thử delegate GPU, dự phòng CPU và trả về `true` khi sẵn sàng. |
| `startCamera(onProgress)` | Yêu cầu luồng webcam 1280×720 hướng về người dùng, bắt đầu phát video và khởi động vòng lặp render. |
| `stopCamera()` | Dừng vòng lặp render và toàn bộ track camera. |
| `onResults(callback)` | Đăng ký callback nhận kết quả mỗi khung hình. |
| `start(callback)` | Khởi động vòng lặp landmarker mỗi khung hình, tùy chọn thay callback. |
| `stop()` | Dừng vòng lặp RAF và xóa canvas lớp phủ. |
| `renderLoop()` | Nhận diện bàn tay trên từng khung video mới, vẽ lớp phủ và gọi callback kết quả. |
| `projectLandmark(point)` | Ánh xạ landmark video đã chuẩn hóa sang pixel của canvas lớp phủ bằng cách scale kiểu cover. |
| `drawOverlay(detections)` | Vẽ video passthrough tùy chọn, xương bàn tay, chấm khớp, đầu ngón và màu phát sáng. |

Module cũng export `HAND_CONNECTIONS`, bảng các cặp landmark tạo thành xương bàn tay.

---

## Python phía máy chủ

### `server.py`

| Hàm / phương thức | Chức năng |
| --- | --- |
| `ARDigitalTwinServer.__init__(...)` | Khởi tạo trình xử lý yêu cầu tệp tĩnh có thư mục gốc là `public/`. |
| `end_headers()` | Thêm CORS thoáng và tắt cache khi phát triển. |
| `send_json(status, payload)` | Gửi phản hồi JSON UTF-8 với content type/length chính xác. |
| `do_POST()` | Triển khai `POST /api/library/import-zip`: kiểm tra kích thước/phần mở rộng, lưu tạm tệp tải lên, chạy `import_zip_to_library.py` và trả về ID/đường dẫn/định dạng thiết bị. |
| `do_GET()` | Xử lý yêu cầu dò của DevTools, phục vụ metadata `GET /api/parts` từ `assembly.json`, còn lại chuyển cho phục vụ tệp tĩnh. |
| `run_server()` | Khởi động máy chủ HTTP đa luồng trên cổng 8000 với khả năng tái sử dụng địa chỉ. |

### `scripts/import_step_to_library.py`

| Hàm | Chức năng |
| --- | --- |
| `slug(value)` | Chuyển tên thành định danh chữ thường có gạch nối an toàn. |
| `label_name(label)` | Đọc thuộc tính tên của nhãn STEP/XCAF dưới dạng chuỗi. |
| `leaf_labels(shape_tool, label)` | Đệ quy trả về các nhãn lá và hình dạng từ một cụm lắp ráp STEP. |
| `write_stl(shape, destination, deflection)` | Tạo lưới cho hình dạng và ghi tệp STL nhị phân. |
| `write_placeholder_thumbnail(destination, name, subtitle)` | Ghi thẻ `thumbnail.svg` hợp lệ được tạo tự động khi gói nhập không có ảnh. |
| `register_device(device_id)` | Thêm/thay thế mục thiết bị trong `public/library/index.json`. |
| `import_step(step_file, device_id, name, category, thumbnail, deflection, replace, source_location)` | Đọc cụm lắp ráp STEP, xuất từng lá thành STL, tạo `manifest.json`, sao chép ảnh thu nhỏ tùy chọn, đăng ký thiết bị và trả về thư mục của nó. |
| `main()` | Điểm vào CLI: phân tích tham số nhập STEP và chạy `import_step`. |

### `scripts/import_zip_to_library.py`

| Hàm | Chức năng |
| --- | --- |
| `safe_extract(archive_path, destination)` | Giải nén an toàn các tệp thông thường từ ZIP, từ chối Zip Slip, symlink, đầu vào không phải ZIP và gói giải nén quá 500 MB. |
| `unique_device_id(preferred)` | Tạo ID thư mục thư viện duy nhất bằng cách slug hóa và thêm hậu tố số. |
| `import_stl_files(stl_files, device_id, name, thumbnail, archive_name)` | Sao chép các STL vào thiết bị thư viện mới, tạo metadata/manifest linh kiện, thêm ảnh thu nhỏ giữ chỗ và đăng ký thiết bị. |
| `import_zip(archive_path, name)` | Giải nén ZIP, ưu tiên tệp STEP lớn nhất (nếu có) để nhập cụm lắp ráp, ngược lại nhập toàn bộ STL, và trả về `(device_id, path, format)`. |
| `main()` | Điểm vào CLI: phân tích tham số archive/name, nhập và in kết quả JSON. |

### `devices/edge_ai_detector.py`

| Hàm / phương thức | Chức năng |
| --- | --- |
| `RobotAnomalyDetector.__init__()` | Định nghĩa giới hạn cảm biến danh nghĩa và huấn luyện Isolation Forest trên dữ liệu nhiệt độ/rung/dòng điện bình thường tổng hợp. |
| `RobotAnomalyDetector.evaluate(joint_id, temp, vib_rms, current)` | Chấm điểm một mẫu telemetry, áp dụng ngưỡng cứng, phân loại mức độ/loại lỗi và trả về báo cáo chẩn đoán. |

### `devices/iot_gateway_simulator.py`

| Hàm / phương thức | Chức năng |
| --- | --- |
| `IoTGatewaySimulator.__init__(ws_uri, mode, fault_joint)` | Lưu cấu hình kết nối/lỗi và tạo bộ phát hiện bất thường. |
| `IoTGatewaySimulator.get_telemetry_frame()` | Tăng thời gian mô phỏng, tạo góc khớp/giá trị cảm biến, chèn chế độ lỗi đã chọn, chạy đánh giá AI và trả về payload telemetry. |
| `IoTGatewaySimulator.run()` | Kết nối WebSocket telemetry, lắng nghe lệnh `set_mode` và truyền khung dữ liệu ở 10 Hz với logic kết nối lại. |
| `listener()` (lồng bên trong) | Đọc lệnh WebSocket và chuyển chế độ/khớp mục tiêu của bộ mô phỏng. |
| `main()` | Điểm vào CLI: phân tích URI/mode/joint và chạy bộ mô phỏng bất đồng bộ. |

### `convert_and_serve.py`

Máy chủ chuyển đổi XML/STEP cũ, được giữ lại bên cạnh bộ nhập thư viện mới.

| Hàm / phương thức | Chức năng |
| --- | --- |
| `parse_xml_and_convert(xml_path, source_dir, out_dir)` | Phân tích cụm lắp ráp XML Simscape, đọc các linh kiện STEP được tham chiếu, chuyển chúng sang STL và ghi `assembly.json`. |
| `CustomHTTPRequestHandler.do_GET()` | Phục vụ metadata `GET /api/parts/<name>` cho từng linh kiện, còn lại chuyển cho `ARDigitalTwinServer`. |
| `CustomHTTPRequestHandler.do_POST()` | Xử lý `POST /upload` cho gói STEP hoặc ZIP/XML, chuyển đổi hình học và ghi `assembly.json`. |
| `start_server()` | Khởi động máy chủ chuyển đổi một luồng cũ trên cổng đã cấu hình. |

Khối `__main__` của `convert_and_serve.py` phân tích `--source`, `--serve-only` và `--port`, tùy chọn chuyển đổi XML đã cấu hình, sau đó khởi động máy chủ.

### `read_step_assembly.py`

| Hàm | Chức năng |
| --- | --- |
| `main()` | Tiện ích CLI mở tệp STEP bằng OCP, chuyển các root và in thông tin chẩn đoán số lượng/loại hình dạng. |

---

## Kiểm thử tự động

| Tệp / hàm | Nội dung kiểm chứng |
| --- | --- |
| `tests/pipeline.mjs` (script cấp cao nhất) | Khởi động máy chủ Python, mở Edge headless qua Playwright và chạy toàn bộ pipeline: tải 5 linh kiện/đơn vị mét, hover đơn, xem tách cụm, pixel shader quét, khôi phục X-ray, chọn/cô lập, khớp màn hình di động, thư viện, kiểm tra, kéo, xoay không gian, UI bằng tay, từ chối camera, thiếu STL và phục hồi khi API lỗi. |
| `testInspection(page)` (`tests/inspection.mjs`) | Bố cục chế độ kiểm tra, zoom bằng con lăn, xếp chồng trên di động, vị trí tách cụm/khôi phục, hành vi camera/cử chỉ và zoom hai tay. |
| `testGrab(page)` (`tests/grab.mjs`) | Kéo linh kiện bằng chuột/tay, hành vi thả, an toàn khi mất dấu tay, khôi phục vị trí gốc và độ chính xác khi nhặt linh kiện đã biến đổi. |
| `testAirRotation(page)` (`tests/air-rotation.mjs`) | Xoay bằng vuốt không gian, giảm dần quán tính, xoay hai tay, dừng bằng phanh, xoay cổ tay khi tay khum quanh tâm hình học và khôi phục tư thế. |
| `testAirDepth()` (`tests/air-depth.mjs`) | Kiểm thử đơn vị về tính độc lập với tốc độ khung hình của quãng di chuyển khi vuốt kèm văng quán tính. |
| `testHandUI(page)` (`tests/hand-ui.mjs`) | Hover/bấm bằng tay trên nút HUD, truy cập UI trong trạng thái quét, hộp thoại trợ giúp và điều khiển zoom. |
| `testLibrary(page)` (`tests/library.mjs`) | Mở/tìm kiếm/chọn danh mục thư viện thiết bị, tải thiết bị khác và hành vi đóng. |

**Chạy bộ kiểm thử**

```powershell
node tests/pipeline.mjs
```

Trình chạy kiểm thử tự khởi động máy chủ trừ khi biến `TEST_URL` được đặt và ghi ảnh chụp màn hình vào `test-results/`.
