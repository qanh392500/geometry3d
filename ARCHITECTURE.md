# Geometry3D — Tài Liệu Kiến Trúc & Luồng Hoạt Động

## Mục lục

1. [Tổng quan hệ thống](#1-tổng-quan-hệ-thống)
2. [Luồng hoạt động đầy đủ](#2-luồng-hoạt-động-đầy-đủ)
3. [Tầng 1 — Giao diện người dùng (App.tsx)](#3-tầng-1--giao-diện-người-dùng-apptsx)
4. [Tầng 2 — AI: Gemma 4 qua DeepInfra (ai/index.ts)](#4-tầng-2--ai-gemma-4-qua-deepinfra-aiindexts)
5. [Tầng 3 — Resolver: Giải tọa độ (resolver/)](#5-tầng-3--resolver-giải-tọa-độ-resolver)
6. [Tầng 4 — Scene Builder (scene/)](#6-tầng-4--scene-builder-scene)
7. [Tầng 5 — ThreeCanvas: Render WebGL](#7-tầng-5--threecanvas-render-webgl)
8. [Schema dữ liệu (types.ts)](#8-schema-dữ-liệu-typests)
9. [Kỹ thuật Hidden-Line Rendering](#9-kỹ-thuật-hidden-line-rendering)
10. [Ví dụ mẫu (examples.ts)](#10-ví-dụ-mẫu-examplests)

---

## 1. Tổng quan hệ thống

**Geometry3D** là ứng dụng web cho phép học sinh lớp 12 nhập mô tả bài toán hình học không gian bằng tiếng Việt, sau đó hệ thống tự động sinh và hiển thị hình 3D tương tác.

### Công nghệ

| Lớp | Công nghệ |
|-----|-----------|
| UI Framework | React 19 + TypeScript |
| 3D Engine | Three.js 0.184 |
| AI | Gemma 4 (`google/gemma-4-26B-A4B-it`) qua DeepInfra |
| Build | Vite |
| Label Rendering | CSS2DRenderer — vẽ nhãn chữ lên canvas 3D |

---

## 2. Luồng hoạt động đầy đủ

```
┌─────────────────────────────────────────────────────────────────────┐
│                         NGƯỜI DÙNG                                  │
│  Nhập API Key + Mô tả bài toán tiếng Việt → Nhấn "Render với AI"   │
└────────────────────────────┬────────────────────────────────────────┘
                             │ description: string (chuỗi mô tả bài toán)
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    TẦNG 2 — AI (ai/index.ts)                        │
│                                                                     │
│  1. Ghép system prompt + "BÀI TOÁN: " + description                │
│  2. Gọi Gemma 4 qua DeepInfra API (stream = bật)                   │
│  3. Đọc từng token stream về → đếm ký tự realtime                  │
│  4. Parse toàn bộ text thành JSON → Scene object                   │
└────────────────────────────┬────────────────────────────────────────┘
                             │ Scene { vertices, edges, faces,
                             │         annotations, camera }
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                 TẦNG 3 — RESOLVER (resolver/)                       │
│                                                                     │
│  resolveScene(scene) → Map<tên_điểm, tọa_độ_3D>                    │
│                                                                     │
│  Lượt 0: Nạp tất cả điểm có tọa độ tường minh (x,y,z)             │
│  Lượt 1..N: Multi-pass — tính điểm "compute" theo thứ tự phụ thuộc │
│    - computeBasic:     midpoint, translate, rotate, scale, …        │
│    - computePerp:      foot_to_plane, foot_to_line, reflect, …      │
│    - computeIntersect: line-plane, line-line, edge-face             │
│    - computeSpecial:   centroid, circumcenter, apex, sphere, …      │
└────────────────────────────┬────────────────────────────────────────┘
                             │ vmap: Map<string, THREE.Vector3>
                             │       (bản đồ tên điểm → tọa độ 3D)
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                TẦNG 4 — SCENE BUILDER (scene/)                      │
│                                                                     │
│  buildScene(scene, vmap) → THREE.Scene (đối tượng cảnh 3D)         │
│                                                                     │
│  ├─ detectSphere → nếu có hình cầu, render riêng rồi return        │
│  ├─ buildFaceGeometry → gộp các mặt → mergeFaceGeometries           │
│  ├─ createHiddenLineMesh → 3 lượt render (nét liền + nét đứt)      │
│  ├─ MeshBasicMaterial → mặt trong suốt (độ mờ ~0.1)               │
│  ├─ buildEdge → cạnh có màu / có nhãn riêng                        │
│  ├─ makeLabel (CSS2DObject) → nhãn chữ tại mỗi đỉnh                │
│  └─ buildAnnotation → ký hiệu góc vuông, góc, vạch, song song, cung│
└────────────────────────────┬────────────────────────────────────────┘
                             │ THREE.Scene
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│              TẦNG 5 — THREECANVAS (ThreeCanvas.tsx)                 │
│                                                                     │
│  - WebGLRenderer + CSS2DRenderer (render 3D + nhãn chữ)            │
│  - PerspectiveCamera (FOV góc nhìn=45°)                             │
│  - OrbitControls (xoay, zoom, kéo)                                  │
│  - Tính bounding box → đặt camera từ azimuth/elevation              │
│  - Vòng lặp requestAnimationFrame (render liên tục)                 │
└────────────────────────────┬────────────────────────────────────────┘
                             │
                             ▼
                    Hiển thị 3D tương tác
```

---

## 3. Tầng 1 — Giao diện người dùng (App.tsx)

### State (trạng thái React)

| State | Kiểu | Mô tả |
|-------|------|-------|
| `apiKey` | `string` | DeepInfra API Key, lưu vào `localStorage` (nhớ khi tải lại trang) |
| `description` | `string` | Mô tả bài toán người dùng nhập |
| `scene` | `Scene \| null` | Kết quả JSON từ AI hoặc ví dụ mẫu |
| `jsonDebug` | `string` | Nội dung JSON để xem debug |
| `loading` | `boolean` | Đang gọi AI hay không |
| `charCount` | `number \| null` | Số ký tự đã nhận về từ stream (hiện realtime) |
| `error` | `string` | Thông báo lỗi nếu có |

### Flow khi nhấn "Render với AI"

```
handleRender()
  → kiểm tra apiKey và description không trống
  → setLoading(true), setCharCount(0)
  → callAI(apiKey, description, callback_đếm_ký_tự)   ← Tầng 2
      mỗi token stream về → setCharCount(số_ký_tự_hiện_tại)
  → setScene(kết_quả)
  → setLoading(false)
```

### Flow khi chọn Ví dụ mẫu

```
loadExample(ex)
  → setScene(ex.scene)   ← bỏ qua AI, dùng JSON tĩnh có sẵn
  → setJsonDebug(...)
```

---

## 4. Tầng 2 — AI: Gemma 4 qua DeepInfra (ai/index.ts)

### Cấu hình model

```
Model:       google/gemma-4-26B-A4B-it   (Gemma 4 — 26 tỷ tham số)
Endpoint:    https://api.deepinfra.com/v1/inference/...
Stream:      bật (nhận từng token về ngay, không đợi xong mới trả)
Temperature: không đặt (mặc định của DeepInfra)
```

### Định dạng input cho Gemma 4

Gemma 4 dùng cú pháp đặc biệt để phân tách các lượt hội thoại:

```
<|begin_of_text|>                        ← bắt đầu toàn bộ đoạn hội thoại

<|start_header_id|>system<|end_header_id|>

[NỘI DUNG SYSTEM PROMPT]                ← hướng dẫn cho AI
<|eot_id|>                               ← end of turn (kết thúc lượt)

<|start_header_id|>user<|end_header_id|>

BÀI TOÁN: [mô tả người dùng nhập]      ← câu hỏi của người dùng
<|eot_id|>

<|start_header_id|>assistant<|end_header_id|>

                                         ← AI bắt đầu trả lời từ đây
```

### System Prompt đầy đủ (có chú thích)

> Đây là toàn bộ nội dung system prompt gửi lên AI. Các dòng `// chú thích` bên dưới KHÔNG có trong prompt thật — chỉ để giải thích cho bạn đọc.

```
Bạn là engine sinh JSON mô tả hình học không gian 3D cho học sinh lớp 12 Việt Nam.

NHIỆM VỤ: Khi nhận mô tả bài toán, hãy trả về ĐÚNG MỘT đối tượng JSON theo schema sau.
Không có text nào khác ngoài JSON.

// ─── SCHEMA TỔNG THỂ ───────────────────────────────────────────────────────
// AI phải trả về đúng cấu trúc này. Mỗi trường là một mảng.

SCHEMA:
{
  "vertices":    [ ...Vertex ],       // danh sách các ĐIỂM của hình
  "edges":       [ ...Edge ],         // danh sách các CẠNH nối 2 điểm
  "faces":       [ ...Face ],         // danh sách các MẶT (đa giác) tô màu mờ
  "annotations": [ ...Annotation ],   // ký hiệu bổ sung: góc vuông, song song...
  "camera":      { "azimuth": number, "elevation": number }
  //              ^^^ góc xoay ngang    ^^^ góc nhìn từ trên xuống
}

// ─── VERTEX (ĐIỂM) ──────────────────────────────────────────────────────────
// Mỗi điểm có thể cho tọa độ thẳng, HOẶC nhờ hệ thống tính tự động.

VERTEX có 2 dạng:
1. Tường minh:  { "id": "A", "x": 0, "y": 0, "z": 0 }
   // id = tên điểm (A, B, S, H...), x y z = tọa độ 3 chiều

2. Tính toán:   { "id": "H", "compute": "<type>", ...args }
   // compute = tên phép tính, args = các tham số đầu vào

// ─── CÁC PHÉP TÍNH TỌA ĐỘ (COMPUTE TYPES) ──────────────────────────────────

CÁC COMPUTE TYPES HỢP LỆ:

- midpoint:              { "of": ["P1","P2"] }
  // Tính TRUNG ĐIỂM của đoạn P1P2

- divide_segment:        { "from":"P1", "to":"P2", "m":1, "n":2 }
  // Chia đoạn P1P2 theo tỉ lệ m:n tính từ P1
  // Ví dụ m=1, n=2 → điểm cách P1 một phần ba đoạn

- translate:             { "from":"P", "vector":[dx,dy,dz] }
  // TỊNH TIẾN điểm P đi một vector [dx, dy, dz]
  // Dùng nhiều để tạo lăng trụ (dịch đáy lên trên)

- reflect_over_plane:    { "point":"P", "plane":["A","B","C"] }
  // ĐỐI XỨNG điểm P qua mặt phẳng xác định bởi 3 điểm A, B, C

- reflect_over_line:     { "point":"P", "line":["A","B"] }
  // ĐỐI XỨNG điểm P qua đường thẳng AB

- rotate:                { "point":"P", "axis_point":"O", "axis_dir":[x,y,z], "angle":90 }
  // QUAY điểm P quanh trục đi qua O theo hướng [x,y,z], góc quay tính bằng độ

- scale_from:            { "point":"P", "center":"O", "k":2 }
  // CO GIÃN điểm P từ tâm O với tỉ lệ k
  // k=2 → điểm ra xa gấp đôi; k=0.5 → điểm vào gần một nửa

- foot_to_plane:         { "from":"P", "plane":["A","B","C"] }
  // Hình chiếu vuông góc (CHÂN ĐƯỜNG VUÔNG GÓC) từ P xuống mặt phẳng (A,B,C)
  // Dùng để tìm chân đường cao của chóp

- foot_to_line:          { "from":"P", "line":["A","B"] }
  // Hình chiếu vuông góc từ P xuống đường thẳng AB
  // Dùng để tính khoảng cách từ điểm đến đường thẳng

- intersect_line_plane:  { "line":["A","B"], "plane":["C","D","E"] }
  // GIAO ĐIỂM của đường thẳng AB với mặt phẳng (C,D,E)

- intersect_line_line:   { "line1":["A","B"], "line2":["C","D"] }
  // GIAO ĐIỂM của đường thẳng AB và đường thẳng CD
  // (nếu chéo nhau thì lấy điểm gần nhất)

- intersect_edge_face:   { "edge":["A","B"], "face":["C","D","E","F"] }
  // GIAO ĐIỂM của cạnh AB với mặt phẳng chứa mặt đa giác C,D,E,F

- circumcenter:          { "of":["A","B","C"] }
  // TÂM ĐƯỜNG TRÒN NGOẠI TIẾP tam giác ABC (cách đều 3 đỉnh)

- centroid:              { "of":["A","B","C"] }
  // TRỌNG TÂM — điểm trung bình của tất cả các điểm đưa vào
  // Dùng để tìm tâm đáy hình chóp

- incenter:              { "of":["A","B","C"] }
  // TÂM ĐƯỜNG TRÒN NỘI TIẾP tam giác ABC (cách đều 3 cạnh)

- apex_regular:          { "base":["A","B","C","D"], "height":3 }
  // ĐỈNH CHÓP ĐỀU — tính điểm đỉnh S nằm thẳng đứng trên tâm đáy, cách height đơn vị

- sphere_center:         { "of":["A","B","C","D","S"] }
  // TÂM MẶT CẦU ngoại tiếp qua các điểm cho trước (cần ít nhất 4 điểm)

- on_circle:             { "center":"O", "radius":2, "angle":0, "plane_normal":[0,1,0] }
  // Điểm nằm TRÊN ĐƯỜNG TRÒN (tâm O, bán kính radius) tại góc angle độ
  // plane_normal xác định mặt phẳng chứa đường tròn

- along_edge:            { "from":"A", "to":"B", "t":0.5 }
  // Điểm nằm TRÊN CẠNH AB tại tham số t (0=tại A, 1=tại B, 0.5=trung điểm)

// ─── EDGE (CẠNH) ────────────────────────────────────────────────────────────

EDGE:
{ "from":"A", "to":"B", "style":"solid"|"dashed"|"dotted", "color":"#hex", "label":"text" }
//                        ^^^^^^ kiểu nét               ^^^^^ màu hex   ^^^^^ nhãn trên cạnh

QUY TẮC STYLE CHO CẠNH:
- "solid"  → nét LIỀN: cạnh nhìn thấy được (phía trước)
- "dashed" → nét ĐỨT:  cạnh bị che khuất (phía sau hình)
- "dashed" + color khác → đường phụ: đường cao, đường kẻ thêm để minh họa
- "dotted" → nét CHẤM:  trục tọa độ, đường tham chiếu không phải cạnh thật

// ─── FACE (MẶT) ─────────────────────────────────────────────────────────────

FACE:
{ "vertices":["A","B","C","D"], "opacity":0.1, "color":"#hex" }
//            ^^^ danh sách đỉnh theo chiều kim đồng hồ nhìn từ ngoài vào
//                                   ^^^ độ trong suốt 0-1 (nhỏ = mờ hơn = nhìn xuyên qua được)

- opacity thường dùng 0.08 ~ 0.15 để mặt gần như trong suốt, chỉ thấy viền

// ─── ANNOTATION (KÝ HIỆU BỔ SUNG) ──────────────────────────────────────────

ANNOTATION TYPES HỢP LỆ:

- right_angle_mark: { "type":"right_angle_mark", "a":"P1", "vertex":"V", "b":"P2" }
  // Vẽ hình vuông nhỏ tại đỉnh V giữa 2 tia VP1 và VP2
  // Ký hiệu GÓC VUÔNG 90° — dùng khi SH ⊥ đáy, hoặc các cạnh vuông góc

- angle_mark:       { "type":"angle_mark", "a":"P1", "vertex":"V", "b":"P2", "label":"α" }
  // Vẽ CUNG TRÒN nhỏ tại đỉnh V để ký hiệu góc P1VP2, kèm nhãn chữ

- distance_label:   { "type":"distance_label", "from":"A", "to":"B", "label":"a" }
  // Ghi nhãn chữ tại TRUNG ĐIỂM đoạn AB (thường để ghi độ dài cạnh)

- tick_mark:        { "type":"tick_mark", "edge":["A","B"], "count":1 }
  // Vẽ 1, 2 hoặc 3 VẠCH NHỎ vuông góc cạnh AB tại trung điểm
  // Ký hiệu các cạnh bằng nhau (count=1 → 1 vạch, count=2 → 2 vạch...)

- parallel_mark:    { "type":"parallel_mark", "edge":["A","B"], "rank":1 }
  // Vẽ mũi tên nhỏ trên cạnh AB — ký hiệu SONG SONG
  // rank=1 → 1 mũi tên, rank=2 → 2 mũi tên (phân biệt 2 cặp song song khác nhau)

- arc_sector:       { "type":"arc_sector", "center":"O", "radius":1,
                      "from_angle":0, "to_angle":180,
                      "plane_normal":[0,1,0], "style":"dashed" }
  // Vẽ CUNG TRÒN (phần đường tròn từ góc from_angle đến to_angle)
  // plane_normal = hướng pháp tuyến mặt phẳng chứa cung (vd [0,1,0] = mặt phẳng nằm ngang)
  // style: "dashed" = nét đứt, "solid" = nét liền

// ─── QUY TẮC TỌA ĐỘ ────────────────────────────────────────────────────────

QUY TẮC TỌA ĐỘ:
- Y = chiều cao (hướng lên trên)       // trục Y là trục thẳng đứng
- Đáy của hình nằm tại Y=0             // mặt đáy chạm "sàn"
- Hình được căn giữa quanh gốc tọa độ // tâm hình gần điểm (0,0,0)
- Chọn kích thước hợp lý (cạnh 1~4 đơn vị)  // không quá to hoặc quá nhỏ

// ─── CAMERA ─────────────────────────────────────────────────────────────────

CAMERA:
- azimuth:   góc xoay ngang (0~360°) — chọn để thấy rõ nhất các cạnh quan trọng
             // 0° = nhìn từ phía Z dương, 90° = nhìn từ phía X dương
- elevation: góc nhìn từ trên xuống (10~45°)
             // 0° = nhìn ngang, 90° = nhìn thẳng từ trên xuống

Chỉ trả về JSON. Không giải thích. Không markdown. Không ```json.
```

### Cơ chế Stream

DeepInfra trả về dữ liệu theo chuẩn **SSE (Server-Sent Events)**:

```
// Mỗi dòng trả về có dạng:
data: {"token":{"text":"{"}}
data: {"token":{"text":"\"vertices\""}}
data: {"token":{"text":":"}}
...
data: [DONE]    ← tín hiệu kết thúc stream

// Code đọc từng dòng, lấy token.text, cộng dồn vào chuỗi accumulated
// Mỗi lần cộng → gọi onChunk(accumulated.length) → UI cập nhật bộ đếm
```

### Xử lý JSON sau stream

```
// Sau khi stream kết thúc, accumulated chứa toàn bộ JSON thô

text = xóa dấu ```json ... ``` nếu AI thêm nhầm

try:
  scene = JSON.parse(text)                     ← thử parse thẳng
catch lỗi:
  match = text.match(/\{[\s\S]*\}/)            ← dùng regex tìm { ... } trong text
  scene = JSON.parse(match[0])                 ← parse phần tìm được
```

---

## 5. Tầng 3 — Resolver: Giải tọa độ (resolver/)

### Mục đích

Chuyển `Scene.vertices` (có thể là tọa độ tường minh hoặc lệnh compute) thành `Map<id, THREE.Vector3>` — bản đồ **tên điểm → tọa độ 3D** đầy đủ cho mọi điểm.

### Thuật toán Multi-pass (nhiều lượt)

```
resolveScene(scene):
  map = {}   // bản đồ tên → tọa độ, ban đầu rỗng

  // Lượt 0: Nạp thẳng các điểm đã có tọa độ
  for v in scene.vertices where v.x !== undefined:
    map[v.id] = Vector3(v.x, v.y, v.z)

  // Lượt 1..N: Tính dần các điểm "compute"
  // (mỗi lượt thử tính tất cả, điểm nào đủ dữ liệu thì tính, thiếu thì bỏ qua)
  computed = danh sách vertices có trường compute
  MAX_PASSES = số điểm compute + 2   // giới hạn an toàn tránh vòng lặp vô tận

  for pass in 0..MAX_PASSES:
    progress = false
    for v in computed:
      if v.id đã có trong map: tiếp tục   // đã tính rồi, bỏ qua
      result = computeVertex(v, map)       // thử tính — trả null nếu input chưa sẵn sàng
      if result != null:
        map[v.id] = result
        progress = true
    if progress == false: dừng            // một lượt không tính được gì → xong
```

> **Tại sao cần multi-pass?**
> Ví dụ: điểm `H` (chân đường cao) cần `A`, `B`, `C` đã biết tọa độ. Nếu `C` lại là điểm compute khác, cần tính `C` trước. Multi-pass tự giải quyết thứ tự phụ thuộc mà không cần AI phải khai báo đúng thứ tự.

### Dispatcher — Phân phối đến đúng module

```typescript
// resolver/index.ts — thử lần lượt 4 module, module nào nhận thì trả kết quả
computeVertex(v, map):
  return computeBasic(v, map)       // phép toán cơ bản
      ?? computePerp(v, map)        // vuông góc, hình chiếu
      ?? computeIntersect(v, map)   // giao điểm
      ?? computeSpecial(v, map)     // điểm đặc biệt
  // ?? là toán tử "nếu null thì thử cái tiếp theo"
```

---

### 5.1 computeBasic — Phép toán cơ bản

**File:** `resolver/computeBasic.ts`

#### `midpoint` — Trung điểm
```
Input:     { "of": ["P1", "P2"] }
Công thức: (P1 + P2) / 2
Ví dụ:     M = midpoint(A, B) → M nằm đúng giữa A và B
```

#### `divide_segment` — Chia đoạn thẳng theo tỉ lệ
```
Input:     { "from":"P1", "to":"P2", "m":1, "n":2 }
Công thức: t = m / (m + n)
           P = P1 + t * (P2 - P1)
Ví dụ:     m=1, n=2 → t=1/3 → điểm cách P1 một phần ba đoạn P1P2
```

#### `translate` — Tịnh tiến
```
Input:     { "from":"P", "vector":[dx,dy,dz] }
Công thức: P + Vector(dx, dy, dz)
Ví dụ:     translate A theo [0,4,0] → điểm A' trên A 4 đơn vị (dùng làm lăng trụ)
```

#### `scale_from` — Co giãn từ tâm
```
Input:     { "point":"P", "center":"O", "k":2 }
Công thức: O + k * (P - O)
Ví dụ:     k=2 → P ra xa tâm O gấp đôi khoảng cách ban đầu
           k=0.5 → P vào gần tâm O còn một nửa khoảng cách
```

#### `rotate` — Quay quanh trục
```
Input:     { "point":"P", "axis_point":"O", "axis_dir":[x,y,z], "angle":90 }
Công thức:
  local = P - axis_point                            // đổi sang hệ tọa độ tâm trục
  local.applyAxisAngle(normalize(axis_dir), angle * π/180)   // quay
  result = local + axis_point                       // đổi lại hệ tọa độ gốc
```

#### `along_edge` — Điểm trên cạnh
```
Input:     { "from":"A", "to":"B", "t":0.5 }
Công thức: A + t * (B - A)
           t=0 → tại A,  t=0.5 → trung điểm,  t=1 → tại B
```

---

### 5.2 computePerp — Vuông góc & phản chiếu

**File:** `resolver/computePerp.ts`

#### `foot_to_plane` — Chân đường vuông góc xuống mặt phẳng
```
Input:     { "from":"P", "plane":["A","B","C"] }
Công thức:
  n = (B - A) × (C - A)      // pháp vectơ của mặt phẳng (vuông góc với mặt phẳng)
  t = (A - P) · n / (n · n)  // hệ số tham số, · là tích vô hướng
  H = P + t * n              // H là chân đường vuông góc từ P xuống mặt phẳng
Ứng dụng: Tìm chân đường cao SH của hình chóp S.ABCD
```

#### `foot_to_line` — Chân đường vuông góc xuống đường thẳng
```
Input:     { "from":"P", "line":["A","B"] }
Công thức:
  d = B - A                           // vectơ chỉ phương đường thẳng
  H = A + d * ((P - A) · d / d · d)  // hình chiếu của P lên đường AB
Ứng dụng: Tính khoảng cách từ điểm S đến cạnh AB
```

#### `reflect_over_plane` — Đối xứng qua mặt phẳng
```
Input:     { "point":"P", "plane":["A","B","C"] }
Công thức:
  n = (B - A) × (C - A)
  t = (A - P) · n / (n · n)
  P' = P + 2 * t * n          // điểm đối xứng = "nhân đôi" khoảng cách đến mặt phẳng
```

#### `reflect_over_line` — Đối xứng qua đường thẳng
```
Input:     { "point":"P", "line":["A","B"] }
Công thức:
  d    = normalize(B - A)                    // vectơ đơn vị theo đường thẳng
  foot = A + d * (P - A) · d                // chân vuông góc từ P xuống AB
  P'   = 2 * foot - P                       // lấy đối xứng qua foot
```

---

### 5.3 computeIntersect — Giao điểm

**File:** `resolver/computeIntersect.ts`

#### `intersect_line_plane` — Giao điểm đường thẳng với mặt phẳng
```
Input:     { "line":["A","B"], "plane":["C","D","E"] }
Công thức:
  n     = (D - C) × (E - C)   // pháp vectơ mặt phẳng
  d     = B - A                // vectơ chỉ phương đường thẳng
  denom = d · n                // mẫu số
  Nếu |denom| < ε (rất nhỏ) → đường thẳng song song mặt phẳng, trả về A
  t = (C - A) · n / denom
  I = A + t * d                // điểm giao
```

#### `intersect_line_line` — Giao điểm 2 đường thẳng
```
Input:     { "line1":["A","B"], "line2":["C","D"] }
Công thức (áp dụng cho cả đường chéo nhau trong không gian):
  d1    = B - A,  d2 = D - C
  cross = d1 × d2              // tích có hướng
  denom = |cross|²
  Nếu denom < ε → 2 đường song song → trả trung điểm(A,C)
  t = (C - A) × d2 · cross / denom
  I = A + t * d1
```

#### `intersect_edge_face` — Giao điểm cạnh với mặt
```
Input:     { "edge":["A","B"], "face":["C","D","E","F"] }
Tương tự intersect_line_plane, dùng 3 đỉnh đầu của face để xác định mặt phẳng:
  n    = (D - C) × (E - C)
  dir  = B - A
  denom = dir · n
  I    = A + dir * (C - A) · n / denom
```

---

### 5.4 computeSpecial — Điểm đặc biệt

**File:** `resolver/computeSpecial.ts`

#### `centroid` — Trọng tâm
```
Input:     { "of":["A","B","C"] }  (có thể nhiều điểm hơn)
Công thức: (A + B + C + ...) / n   // trung bình cộng tọa độ
Ứng dụng: Tìm tâm đáy hình chóp đều
```

#### `circumcenter` — Tâm đường tròn ngoại tiếp
```
Input:     { "of":["A","B","C"] }
Công thức (3D):
  ab = B - A,  ac = C - A
  cross = ab × ac              // pháp vectơ mặt phẳng tam giác
  d = |cross|² * 2
  x = (cross × ab) * |ac|² + (ac × cross) * |ab|²
  x /= d
  O = A + x                    // tâm ngoại tiếp nằm trong mặt phẳng tam giác, cách đều 3 đỉnh
```

#### `incenter` — Tâm đường tròn nội tiếp
```
Input:     { "of":["A","B","C"] }
Công thức: Trung bình có trọng số, trọng số = độ dài cạnh đối diện
  a = |BC| (cạnh đối diện với A)
  b = |AC| (cạnh đối diện với B)
  c = |AB| (cạnh đối diện với C)
  I = (a*A + b*B + c*C) / (a + b + c)
```

#### `apex_regular` — Đỉnh chóp đều
```
Input:     { "base":["A","B","C","D"], "height":3 }
Công thức:
  center = trọng tâm các điểm đáy
  n = normalize((B - A) × (C - A))   // pháp vectơ đáy
  Nếu n.y < 0: đảo ngược n           // đảm bảo hướng lên trên
  S = center + n * height            // đỉnh chóp thẳng đứng trên tâm đáy
```

#### `sphere_center` — Tâm mặt cầu ngoại tiếp
```
Input:     { "of":["A","B","C","D"] }  (cần ít nhất 4 điểm)
Công thức (quy tắc Cramer — giải hệ phương trình 3 ẩn):
  Từ điều kiện |O - Pi|² = |O - P0|² (tâm cách đều mọi điểm), ta lập hệ:
    2(xi - x0)*ox + 2(yi - y0)*oy + 2(zi - z0)*oz = |Pi|² - |P0|²
  Giải 3 ẩn ox, oy, oz bằng định thức:
    D   = det3(ma_trận_hệ_số)
    ox  = det3(thay cột 1 bằng vế phải) / D
    oy  = det3(thay cột 2 bằng vế phải) / D
    oz  = det3(thay cột 3 bằng vế phải) / D
```

#### `on_circle` — Điểm trên đường tròn
```
Input:     { "center":"O", "radius":2, "angle":45, "plane_normal":[0,1,0] }
Công thức:
  pn = normalize(plane_normal)             // hướng vuông góc với mặt phẳng đường tròn
  u  = normalize(pn × up)                  // trục ngang trong mặt phẳng
  w  = normalize(pn × u)                   // trục dọc trong mặt phẳng
  P  = O + r*cos(angle)*u + r*sin(angle)*w // tọa độ điểm trên đường tròn
  // Tương tự tọa độ cực: x = r*cos(θ), y = r*sin(θ)
```

---

## 6. Tầng 4 — Scene Builder (scene/)

### buildScene — Điều phối tổng thể

**File:** `scene/index.ts`

```
buildScene(scene, vmap):

  1. detectSphere(scene, vmap)
     → Kiểm tra xem có vertex dùng compute "sphere_center" không
     → Nếu có: vẽ hình cầu Three.js riêng rồi return ngay
       (không dùng cách vẽ cạnh/mặt thông thường vì cầu có quá nhiều mặt)

  2. Thu thập mặt:
     Với mỗi face → buildFaceGeometry(danh_sách_điểm) → lưu vào faceGeos[]

  3. Gộp và render nét:
     mergeFaceGeometries(faceGeos) → 1 geometry tổng hợp duy nhất
     createHiddenLineMesh(geometry) → nhóm 3 lớp:
       - Lớp 1 (occluder): ghi depth buffer, không hiện màu
       - Lớp 2 (hidden):   nét đứt xám — cạnh bị che khuất
       - Lớp 3 (visible):  nét liền đậm — cạnh nhìn thấy

  4. Render mặt trong suốt:
     Với mỗi face → MeshBasicMaterial (opacity ~0.1, double-sided)
     → Giúp phân biệt chiều sâu (mặt gần sáng hơn mặt xa)

  5. Cạnh đặc biệt (có màu hoặc nhãn):
     Với mỗi edge CÓ color hoặc label → buildEdge(...)
     (cạnh thường không cần vì HiddenLineMesh đã lo)

  6. Nhãn và ký hiệu:
     - makeLabel(tên_điểm) → CSS2DObject (nhãn chữ HTML đặt lên canvas)
     - buildAnnotation(ký_hiệu, vmap) → góc vuông, cung, vạch, mũi tên song song
```

### buildEdge — Vẽ cạnh

**File:** `scene/buildEdge.ts`

| Style | Loại nét | dashSize (đoạn đặc) | gapSize (khoảng trống) |
|-------|----------|---------------------|------------------------|
| `solid` — nét liền | `LineBasicMaterial` | — | — |
| `dashed` — nét đứt | `LineDashedMaterial` | 0.15 | 0.08 |
| `dotted` — nét chấm | `LineDashedMaterial` | 0.03 | 0.10 |

### buildAnnotations — Ký hiệu bổ sung

**File:** `scene/buildAnnotations.ts`

#### `right_angle_mark` — Ký hiệu góc vuông
```
Vẽ hình vuông nhỏ tại đỉnh V, giữa 2 tia VA và VB
Kích thước cạnh hình vuông: 0.12 đơn vị
Tính 3 điểm:
  da = normalize(A - V) * 0.12   // bước về phía A
  db = normalize(B - V) * 0.12   // bước về phía B
  Vẽ đường gãy: [V+da] → [V+da+db] → [V+db]
```

#### `angle_mark` — Ký hiệu góc
```
Vẽ cung tròn nhỏ từ tia VA đến tia VB, bán kính radius
32 điểm nội suy dọc theo cung: lerp(da, db, i/32).normalize() * radius
Kèm nhãn chữ (α, β...) nếu có
```

#### `tick_mark` — Vạch ký hiệu cạnh bằng nhau
```
Vẽ 1-3 vạch ngắn vuông góc cạnh AB tại trung điểm
count = số vạch
Khoảng cách giữa các vạch: 0.08 đơn vị
```

#### `parallel_mark` — Ký hiệu song song
```
Vẽ 1-2 mũi tên nhỏ hướng dọc theo cạnh AB tại trung điểm
rank = số mũi tên (rank=1: một cặp song song, rank=2: hai cặp khác nhau)
Khoảng cách giữa mũi tên: 0.12 đơn vị
```

#### `distance_label` — Nhãn độ dài
```
Ghi nhãn chữ tại trung điểm đoạn AB (ví dụ: "a", "2√2")
```

#### `arc_sector` — Cung tròn
```
Vẽ cung tròn trong mặt phẳng xác định bởi plane_normal
64 điểm từ from_angle đến to_angle (theo độ)
Style: "dashed" = nét đứt (đường chuẩn bị), "solid" = nét liền
```

---

## 7. Tầng 5 — ThreeCanvas: Render WebGL

**File:** `ThreeCanvas.tsx`

### Khởi tạo (useEffect chạy 1 lần khi component mount)

```
WebGLRenderer     antialiasing=true (làm mịn cạnh), pixelRatio=devicePixelRatio (màn Retina)
CSS2DRenderer     lớp overlay HTML để vẽ nhãn chữ lên trên canvas 3D
                  pointerEvents=none → không chặn sự kiện chuột
PerspectiveCamera FOV=45° (góc nhìn), near=0.1, far=1000 (khoảng hiển thị)
OrbitControls     enableDamping=true → cảm giác "quán tính" khi xoay
                  dampingFactor=0.07 → độ giảm dần (nhỏ = mượt hơn)
AnimationLoop     requestAnimationFrame → controls.update() → render mỗi frame
ResizeObserver    cập nhật camera.aspect + renderer.setSize khi cửa sổ thay đổi kích thước
```

### Cập nhật scene (useEffect theo [scene] prop)

```
Khi scene prop thay đổi:
  1. resolveScene(scene)         → vmap (bản đồ điểm → tọa độ)
  2. buildScene(scene, vmap)     → threeScene (đối tượng 3D)
  3. sceneObjRef.current = threeScene  → vòng lặp render sẽ dùng scene mới

  Đặt vị trí camera:
  4. Tính bounding box của tất cả điểm trong vmap
  5. center = tâm của bounding box
  6. size   = đường chéo của bounding box (kích thước tổng thể)
  7. dist   = max(size * 2.2, 5)   hoặc cam.distance nếu có
             → khoảng cách đủ xa để thấy toàn bộ hình

  8. Chuyển azimuth, elevation từ độ sang radian
  9. Đặt camera theo tọa độ cầu:
     camera.x = center.x + dist * cos(el) * sin(az)
     camera.y = center.y + dist * sin(el)
     camera.z = center.z + dist * cos(el) * cos(az)
     // Nhìn từ góc azimuth (ngang) và elevation (cao) về tâm hình

  10. controls.target = center → OrbitControls xoay xung quanh tâm hình
```

---

## 8. Schema dữ liệu (types.ts)

### Vertex — Điểm

```typescript
interface Vertex {
  id: string                           // tên điểm: "A", "H", "S", ...
  x?: number; y?: number; z?: number   // tọa độ tường minh (nếu không dùng compute)
  compute?: string                     // tên phép tính để tự động tính tọa độ

  // Tham số chung:
  of?: string[]                        // dùng cho midpoint, centroid, circumcenter...
  from?: string; to?: string           // điểm đầu và điểm cuối
  vector?: [number, number, number]    // vector tịnh tiến [dx, dy, dz]
  point?: string                       // điểm cần xử lý (reflect, foot_to...)
  plane?: string[]                     // 3 điểm xác định mặt phẳng
  line?: string[]                      // 2 điểm xác định đường thẳng
  line1?: string[]; line2?: string[]   // 2 đường thẳng (cho intersect_line_line)
  edge?: string[]; face?: string[]     // cạnh và mặt (cho intersect_edge_face)
  base?: string[]                      // đỉnh đáy chóp (cho apex_regular)
  height?: number                      // chiều cao chóp
  m?: number; n?: number               // tỉ lệ chia đoạn m:n
  t?: number                           // tham số along_edge (0~1)
  k?: number                           // hệ số co giãn (scale_from)
  center?: string                      // tên điểm tâm (on_circle)
  radius?: number                      // bán kính đường tròn
  angle?: number                       // góc (độ) cho on_circle hoặc rotate
  plane_normal?: [number, number, number]  // pháp vectơ mặt phẳng chứa đường tròn
  axis_point?: string                  // điểm trên trục quay (rotate)
  axis_dir?: [number, number, number]  // hướng trục quay

  // Hiển thị:
  label?: string                       // nhãn hiển thị (mặc định = id)
  label_offset?: [number, number, number]  // dịch nhãn ra khỏi điểm
  show_label?: boolean                 // false = ẩn nhãn điểm này
}
```

### Edge — Cạnh

```typescript
interface Edge {
  from: string; to: string            // tên 2 điểm đầu và cuối
  style?: 'solid' | 'dashed' | 'dotted'  // kiểu nét: liền / đứt / chấm
  color?: string                      // màu hex, ví dụ "#e74c3c" (đỏ)
  width?: number                      // độ dày nét (px)
  label?: string                      // nhãn giữa cạnh (ví dụ: "h", "a√2")
  label_offset?: number               // dịch nhãn ra ngoài cạnh
  arrow?: boolean                     // có vẽ mũi tên ở cuối không
}
```

### Face — Mặt

```typescript
interface Face {
  vertices: string[]                  // danh sách đỉnh, theo chiều kim đồng hồ nhìn từ ngoài
  opacity?: number                    // độ trong suốt: 0.08 ~ 0.15 (nhỏ = gần như trong suốt)
  color?: string                      // màu mặt, mặc định xanh dương nhạt
  side?: 'front' | 'back' | 'double' // mặt nào được vẽ (mặc định double = cả hai)
}
```

### Annotation — Ký hiệu bổ sung

```typescript
interface Annotation {
  type: string                         // loại: right_angle_mark | angle_mark | ...
  a?: string; vertex?: string; b?: string   // 3 điểm xác định góc (a-vertex-b)
  label?: string                       // nhãn chữ kèm theo
  radius?: number                      // bán kính cung tròn ký hiệu góc
  from?: string; to?: string           // 2 điểm cho distance_label
  edge?: [string, string]              // cạnh cho tick_mark, parallel_mark
  count?: number                       // số vạch tick (1, 2, 3)
  rank?: number                        // cấp song song (1 hoặc 2)
  center?: string                      // tâm cung tròn (arc_sector)
  from_angle?: number; to_angle?: number   // góc bắt đầu và kết thúc cung (độ)
  plane_normal?: [number, number, number]  // pháp vectơ mặt phẳng chứa cung
  style?: string                       // "dashed" hoặc "solid"
  color?: string                       // màu ký hiệu
}
```

### Scene — Toàn bộ cảnh 3D

```typescript
interface Scene {
  vertices:    Vertex[]        // danh sách điểm
  edges:       Edge[]          // danh sách cạnh
  faces:       Face[]          // danh sách mặt
  annotations: Annotation[]   // danh sách ký hiệu bổ sung
  camera?: {
    azimuth?:   number         // góc xoay ngang 0-360°
    elevation?: number         // góc nhìn từ trên xuống 10-45°
    distance?:  number         // khoảng cách camera (tự tính nếu không có)
    target?:    [number, number, number]  // điểm camera nhìn vào
  }
  style?: {
    face_opacity?: number      // độ mờ mặc định cho tất cả mặt
    edge_color?:  string       // màu mặc định cho tất cả cạnh
    vertex_color?: string      // màu mặc định cho nhãn đỉnh
    label_size?:  number       // cỡ chữ nhãn
    background?:  string       // màu nền canvas
    axes?:        boolean      // có hiện trục tọa độ xyz không
  }
}
```

---

## 9. Kỹ thuật Hidden-Line Rendering

**File:** `scene/HiddenLineMesh.ts`

Đây là kỹ thuật quan trọng nhất để tạo ra hình hình học trông như trong sách giáo khoa — cạnh nhìn thấy là **nét liền đậm**, cạnh bị che là **nét đứt xám nhạt**.

### Vấn đề cần giải quyết

GPU không tự phân biệt "đường nào bị che". Nếu vẽ tất cả cạnh như nhau, sẽ không thấy được chiều sâu. Kỹ thuật 3 lượt render giải quyết điều này.

### 3 lượt render (3-Pass)

```
geometry = tất cả faces gộp lại thành 1 khối
edges    = THREE.EdgesGeometry(geometry, thresholdAngle=1°)
           // Chỉ sinh cạnh nếu góc giữa 2 mặt kề > 1° → lọc bỏ cạnh tam giác nội bộ

─────────────────────────────────────────────────────────────────

Lượt 1 — Occluder (renderOrder=0, vẽ trước nhất):
  Material: MeshBasicMaterial
    colorWrite: false    → KHÔNG vẽ màu ra màn hình
    depthWrite: true     → CHỈ GHI vào depth buffer (bộ nhớ độ sâu)
    polygonOffset: factor=1, units=1
                         → đẩy bề mặt nhẹ ra xa camera để tránh z-fighting
                         → (z-fighting là hiện tượng 2 mặt cùng độ sâu nhấp nháy)
  Kết quả: depth buffer chứa "bản đồ độ sâu" — biết cái gì đang ở phía trước

─────────────────────────────────────────────────────────────────

Lượt 2 — Cạnh ẩn/nét đứt (renderOrder=1, vẽ sau lượt 1):
  Material: LineDashedMaterial
    depthFunc: GreaterDepth   → CHỈ HIỆN pixel nếu depth của đường > depth buffer
                               → tức là đường đang Ở PHÍA SAU mặt → đang bị che
    color: #888888 (xám)
    opacity: 0.45 (hơi trong suốt)
    dashSize: 0.15, gapSize: 0.08  → tạo nét đứt
    depthWrite: false         → không ghi đè depth buffer
  Kết quả: phần cạnh bị che bởi mặt hình → hiện bằng nét đứt xám nhạt

─────────────────────────────────────────────────────────────────

Lượt 3 — Cạnh hiện/nét liền (renderOrder=2, vẽ cuối cùng):
  Material: LineBasicMaterial
    depthTest: true (mặc định) → CHỈ HIỆN pixel nếu depth đường ≤ depth buffer
                               → tức là đường đang ở PHÍA TRƯỚC → không bị che
    color: #1a1a2e (xanh đen đậm)
    depthWrite: false
  Kết quả: phần cạnh không bị che → hiện bằng nét liền đậm
```

### Tại sao phải gộp tất cả faces trước khi tạo EdgesGeometry?

`THREE.EdgesGeometry` chỉ sinh cạnh ở ranh giới giữa 2 mặt kề nếu góc giữa chúng > `thresholdAngle`.

- Nếu mỗi face là geometry riêng biệt → không có mặt kề → mọi cạnh đều được sinh → cạnh bị chia nhỏ thành nhiều đoạn tam giác → hình xấu
- Gộp tất cả faces thành 1 geometry → EdgesGeometry xử lý đúng topology → chỉ sinh cạnh thật sự của hình học

---

## 10. Ví dụ mẫu (examples.ts)

Có 5 ví dụ tĩnh để test renderer mà không cần AI API:

| # | Tên | Compute types sử dụng |
|---|-----|-----------------------|
| 1 | Chóp tứ giác đều S.ABCD (a=2, h=3) | `apex_regular` (đỉnh chóp), `centroid` (tâm đáy), `foot_to_plane` (chân đường cao) |
| 2 | Lăng trụ tam giác đều ABC.A'B'C' | `translate` (tịnh tiến đáy lên trên) |
| 3 | Chóp + thiết diện qua trung điểm 3 cạnh | `apex_regular`, `midpoint` (trung điểm cạnh) |
| 4 | Hình hộp chữ nhật | `translate` (tịnh tiến 4 đỉnh đáy lên tạo mặt trên) |
| 5 | Chóp không đều + đường cao + chân vuông góc | `foot_to_plane` (chân đường cao xuống mặt đáy), `foot_to_line` (chân vuông góc xuống cạnh) |

---

*Tài liệu này mô tả trạng thái code tại ngày 2026-05-01.*
