# KIẾN TRÚC ĐẦY ĐỦ — AGENT VẼ HÌNH TOÁN HỌC 3D

---

## 1. TỔNG QUAN FLOW (Design mới — DeepSeek + Function Calling)

Mỗi step gồm **1 LLM call + 1 deterministic validate**:

```
Bước 0 (1 lần): DECOMPOSE
  input:  đề bài
  output: checklist yêu_cầu + danh sách điểm đặc biệt

Bước n (lặp):
  Call 1 — AGENT_TURN (LLM):
    input:  state.semantic (de_bai + yeu_cau + diem_da_co + history gần nhất)
    output: tool_name + params  (qua function calling, constrained decoding)

  Call 2 — VALIDATE_APPLY (deterministic, không LLM):
    - validate schema (jsonschema)
    - validate semantic (ref đến điểm đã tồn tại, v.v.)
    - generate delta (deterministic)
    - merge delta vào scene
    - dry-run resolver
    - update semantic memory
    - append history + snapshot

  Nếu AGENT_TURN trả về DONE → render state.scene
```

---

## 2. NGUYÊN TẮC JSON DELTA

Mỗi tool chỉ trả về **PHẦN NÓ THÊM VÀO**, không viết lại toàn bộ:

```
json_delta = {
  vertices:    [...],  // chỉ các vertex mới
  edges:       [...],  // chỉ các edge mới
  faces:       [...],  // chỉ các face mới
  annotations: [...]   // chỉ các annotation mới
}
```

Merge:
```
json_scene.vertices = [...json_scene.vertices, ...json_delta.vertices]
(tương tự edges, faces, annotations)
```

Resolver tự xử lý dependency giữa các vertex (multi-pass).
Vertex compute có thể tham chiếu vertex từ bất kỳ tool nào trước đó.

---

## 3. VẤN ĐỀ CỦA DESIGN CŨ

**1. JSON tích lũy gửi lại mỗi turn → context bùng nổ.** Sau 10 bước, prompt chứa toàn bộ JSON 10 bước trước. Với scene phức tạp, JSON có thể vài KB. Context window sẽ vỡ rất nhanh, và càng gần cuối context router càng dễ nhầm.

**2. Router không biết "đề đã làm xong những gì về mặt ngữ nghĩa".** AI thấy JSON `{vertices: [...], edges: [...]}` nhưng đó là dữ liệu thấp tầng. Câu hỏi router cần trả lời là "đề bài đã được vẽ tới đâu?", không phải "scene có những vertex nào?". Cho JSON xem là cho sai thông tin.

**3. Không có validation giữa các bước.** Nếu AI sinh sai params bước 3, lỗi đó truyền hết các bước sau. Khi DONE mới phát hiện thì không sửa được.

**4. Không có cơ chế "đề bài còn gì chưa làm".** AI tự quyết bao giờ DONE, dễ bỏ sót yêu cầu. Đề bảo "vẽ chóp, lấy trung điểm M của SA, vẽ MH" → AI có thể DONE sau khi vẽ chóp.

**5. Không có rollback.** Nếu bước 5 sai, không có cách nào quay lại bước 4 mà không chạy lại từ đầu.

---

## 4. THIẾT KẾ MỚI — Two-track Agent Loop

Ý tưởng cốt lõi: tách **memory ngữ nghĩa** (cao tầng, để AI suy luận) khỏi **memory cấu trúc** (thấp tầng, để executor build scene). AI chỉ đọc cái thứ nhất, executor chỉ ghi cái thứ hai.

### Kiến trúc tổng thể

```
                    ┌─────────────────────────────────┐
                    │       AGENT STATE (memory)       │
                    │                                  │
                    │  ┌──────────┐    ┌────────────┐ │
                    │  │ semantic │    │   scene    │ │
                    │  │  memory  │    │  (json)    │ │
                    │  └──────────┘    └────────────┘ │
                    │     ↑                  ↑        │
                    │     │                  │        │
                    │   AI đọc            executor    │
                    │                       ghi       │
                    └─────────────────────────────────┘
                              ↑           ↑
                              │           │
                    ┌─────────┴───┐   ┌──┴──────────┐
                    │   Planner   │   │  Executor   │
                    │  (DeepSeek) │   │(deterministic)│
                    └─────────────┘   └─────────────┘
```

### Components

**1. Semantic memory** — checklist + diễn giải cao tầng:

```json
{
  "de_bai_goc": "Cho hình chóp S.ABCD đáy là hình vuông cạnh 2, SA vuông góc đáy, SA = 3. Gọi M là trung điểm SA. Vẽ MH vuông góc với (SBC).",
  "yeu_cau": [
    { "id": "y1", "mo_ta": "Vẽ hình chóp S.ABCD đáy vuông cạnh 2",  "trang_thai": "xong",      "tool_da_dung": ["extrude"] },
    { "id": "y2", "mo_ta": "Đánh dấu SA vuông góc đáy",               "trang_thai": "xong",      "tool_da_dung": ["danh_dau_vuong_goc"] },
    { "id": "y3", "mo_ta": "Lấy M là trung điểm SA",                  "trang_thai": "xong",      "tool_da_dung": ["lay_diem"] },
    { "id": "y4", "mo_ta": "Vẽ MH vuông góc với mặt (SBC)",           "trang_thai": "dang_lam",  "tool_da_dung": ["lay_diem"] },
    { "id": "y5", "mo_ta": "Vẽ đoạn MH",                              "trang_thai": "chua_lam",  "tool_da_dung": [] }
  ],
  "diem_da_co": ["S","A","B","C","D","M","H"],
  "ghi_chu": "H là chân vuông góc của M lên (SBC), đã có"
}
```

**2. Scene** — JSON cấu trúc thật, append-only, executor toàn quyền.

**3. History + Snapshots** — log các action đã thực hiện, hỗ trợ rollback:

```json
[
  { "step": 1, "tool": "extrude",            "params": {...}, "delta": {...}, "snapshot": { "scene": {...}, "semantic": {...} } },
  { "step": 2, "tool": "danh_dau_vuong_goc", "params": {...}, "delta": {...}, "snapshot": { "scene": {...}, "semantic": {...} } }
]
```

**Snapshot lưu gì**: deep copy của cả `scene` + `semantic` tại thời điểm sau bước đó.
**Immutability**: mỗi step tạo object mới (spread operator / Object.assign), không mutate in-place.
**Rollback về step k**: `state = { ...history[k].snapshot, history: history.slice(0, k+1), step: k }`.
**Memory**: với ~30 step, mỗi snapshot vài KB → tổng <1MB, không cần lo.

---

## 5. FLOW CHI TIẾT

### Bước 0 — Decompose (gọi LLM 1 lần)

**Goal**: bóc tách đề bài thành checklist các yêu cầu.

```
SYSTEM_DECOMPOSE:
"""
Bạn là trợ lý phân tích đề toán hình học không gian lớp 12.
Nhiệm vụ: đọc đề bài và bóc tách thành danh sách các YÊU CẦU VẼ riêng biệt.
Mỗi yêu cầu là một thao tác hình học cụ thể, nguyên tử (không thể chia nhỏ thêm).

Quy tắc:
- Liệt kê theo thứ tự thực hiện hợp lý (vẽ khối trước, lấy điểm sau, nối đường sau nữa)
- Đặt tên điểm đúng như đề bài
- Nếu đề dùng ký hiệu như SA ⊥ (ABCD), ghi rõ vào ghi_chu

Trả về JSON:
{
  "yeu_cau": [
    { "id": "y1", "mo_ta": "..." },
    ...
  ],
  "diem_dac_biet": ["S","A","B","C","D","M",...],
  "ghi_chu": "..."
}
"""

USER: "Đề bài: {de_bai}"
```

Ví dụ:
```
Đề: "Cho chóp S.ABC. Gọi M là trung điểm AB. Vẽ SM."
Output:
{
  "yeu_cau": [
    {"id":"y1","mo_ta":"Vẽ hình chóp S.ABC"},
    {"id":"y2","mo_ta":"Lấy M là trung điểm AB"},
    {"id":"y3","mo_ta":"Vẽ đoạn SM"}
  ],
  "diem_dac_biet": ["S","A","B","C","M"],
  "ghi_chu": ""
}
```

Khởi tạo state:

```typescript
state = {
  semantic: {
    de_bai_goc,
    yeu_cau: decomp.yeu_cau.map(y => ({...y, trang_thai: "chua_lam", tool_da_dung: []})),
    diem_da_co: [],
    ghi_chu: decomp.ghi_chu
  },
  scene: { vertices: [], edges: [], faces: [], annotations: [] },
  history: [],
  step: 0
}
```

### Bước n — Vòng lặp chính (1 LLM call/step)

```
Call 1 — AGENT_TURN (LLM, function calling):
  input:  render_state(state)  →  ~300-500 token
  tools:  TOOLS_SPEC (18 tools, ~3000 token — cacheable)
  output: { tool_name, params, _yeu_cau_id }

Call 2 — VALIDATE_APPLY (deterministic):
  - validate schema
  - validate semantic
  - generate delta
  - merge + dry-run resolve
  - update semantic memory với _yeu_cau_id
  - append history + snapshot
```

**Lưu ý về `_yeu_cau_id`**: mỗi tool schema có thêm field `_yeu_cau_id` (optional string). Model được khuyến khích điền id của yêu cầu đang làm. Nếu không có → VALIDATE_APPLY dùng heuristic: tìm yêu cầu `dang_lam` đầu tiên, nếu không có thì `chua_lam` đầu tiên.

---

## 6. DEEPINFRA CAPABILITIES

**1. Function calling (tool use)** — supported trên 73/80 models. Function calling = constrained decoding cho tool arguments, đúng kiểu cần cho agent loop.

**2. JSON mode** — guarantee tất cả token output conforms to valid JSON, có sẵn miễn phí trên mọi model qua `response_format: {"type": "json_object"}`. Chỉ guarantee JSON hợp lệ, không guarantee theo schema.

**3. JSON schema strict mode** — nhiều model như Qwen3, DeepSeek support `json_schema` strict qua API tương thích OpenAI. Không phải mọi model, cần test theo từng model cụ thể.

**4. OpenAI-compatible API** — drop-in replacement, dùng OpenAI SDK với `base_url=https://api.deepinfra.com/v1/openai`.

**5. Context caching** — cached input ~$0.02-0.05/M vs standard ~$0.23/M. System prompt + TOOLS_SPEC không đổi giữa các step → hoàn toàn cacheable → giảm ~80% cost input.

**6. Models đáng chú ý (đầu 2026):**

| Model | Context | Input $/M | Output $/M | Ghi chú |
|---|---|---|---|---|
| DeepSeek V3.2 | 128K | ~0.20 | ~0.77 | Reasoning mode, tool use, multilingual mạnh |
| DeepSeek V3.1 Terminus | 128K | ~0.27 | ~0.95 | Stable, tool use tốt |
| Qwen3.5-397B-A17B | 262K | cao hơn | cao hơn | Top accuracy, multilingual 201 ngôn ngữ |
| DeepSeek V4 Pro | 128K+ | ~2.17 | cao | Đỉnh accuracy hiện tại |
| Kimi K2.6 | dài | tb-cao | tb-cao | Top intelligence trên DeepInfra |

---

## 7. KHUYẾN NGHỊ MODEL

**Default cho v1: `deepseek-ai/DeepSeek-V3.2`** cho TẤT CẢ vai trò.

Lý do:
- Tool use chất lượng cao, output schema-conformant ổn
- Multilingual rất tốt cho đề Việt
- 128K context — không cần lo gì về memory budget với 18 tool + state
- Reasoning mode bật được khi cần (decompose, planning phức tạp)
- Cost: 1 đề bài chạy ~15 step ≈ ~30k token total ≈ $0.01-0.03/đề (trước cache), ~$0.005-0.01 sau cache

**Upgrade path khi cần accuracy cao hơn**:
- Decompose: `deepseek-ai/DeepSeek-V4-Pro` (chỉ 1 lần/đề, đầu tư đáng)
- AGENT_TURN: giữ DeepSeek V3.2

Không dùng Gemma hay model nhỏ — với DeepInfra, không có ưu thế cost vs DeepSeek. Cùng tiền, model lớn hơn cho accuracy cao hơn nhiều.

---

## 8. AGENT_TURN PROMPT STRUCTURE

```python
tools = [
  {
    "type": "function",
    "function": {
      "name": "extrude",
      "description": "Vẽ hình chóp/lăng trụ/hộp/lập phương/chóp cụt — gộp tất cả khối extrude từ một đa giác đáy",
      "parameters": EXTRUDE_JSON_SCHEMA
    }
  },
  # ... 17 tool khác, kể cả DONE
]

messages = [
  {"role": "system", "content": SYSTEM_PROMPT_AGENT},
  {"role": "user",   "content": render_state(state)}
]

response = client.chat.completions.create(
  model="deepseek-ai/DeepSeek-V3.2",
  messages=messages,
  tools=tools,
  tool_choice="required",   # ép phải gọi tool, không cho viết text thường
  temperature=0.0,
)

tool_call = response.choices[0].message.tool_calls[0]
tool_name = tool_call.function.name
params    = json.loads(tool_call.function.arguments)
# params có thể chứa _yeu_cau_id nếu model điền
```

---

## 9. SYSTEM_PROMPT_AGENT

```
Bạn là agent vẽ hình toán học 3D.

QUY TẮC:
1. Mỗi lượt chọn ĐÚNG MỘT yêu cầu tiếp theo và gọi tool tương ứng.
2. Ưu tiên yêu cầu có trang_thai = "dang_lam", sau đó "chua_lam".
3. Khi tham chiếu điểm, chỉ dùng tên trong "diem_da_co".
4. Khi tất cả yêu cầu đã xong, gọi DONE.
5. Nếu yêu cầu cần nhiều bước (vd "vẽ MH vuông góc (SBC)" = tạo H + vẽ cạnh + đánh dấu vuông góc),
   làm từng bước, mỗi lượt 1 tool.
6. Điền _yeu_cau_id vào params để hệ thống biết yêu cầu nào đang được làm.

WORKFLOW PATTERN cho các thao tác phổ biến:
- "Vẽ hình chiếu H của X lên mặt (ABC)":
    Bước 1: lay_diem (phep="project", diem=X, qua_loai="mat", qua_data=[A,B,C], _yeu_cau_id="y4")
    Bước 2: ve_canh (tu=X, den=H, color="#e74c3c", _yeu_cau_id="y4")
    Bước 3: danh_dau_vuong_goc (tai=H, voi=[X, A], _yeu_cau_id="y4")
- "Lấy trung điểm M của AB":
    lay_diem (phep="midpoint", cua=[A,B], _yeu_cau_id="y2")
- "Vẽ chóp tứ giác đều cạnh đáy a, cao h":
    extrude (day_loai="tu_giac_deu", day_canh=a, dinh_loai="apex", cao=h, _yeu_cau_id="y1")
```

---

## 10. RENDER STATE CHO MỖI TURN

```python
def render_state(state: AgentState) -> str:
    return f"""
ĐỀ BÀI: {state.semantic.de_bai_goc}

CÁC YÊU CẦU:
{format_yeu_cau(state.semantic.yeu_cau)}

CÁC ĐIỂM ĐÃ CÓ TRONG SCENE: {", ".join(state.semantic.diem_da_co) or "(chưa có điểm nào)"}

GHI CHÚ: {state.semantic.ghi_chu or "(không)"}

LỊCH SỬ TOOL ĐÃ DÙNG (3 lượt gần nhất):
{format_recent_history(state.history, n=3)}

Hãy chọn tool tiếp theo và sinh params. Nhớ điền _yeu_cau_id.
"""

def format_yeu_cau(yc_list):
    icons = {"chua_lam": "[ ]", "dang_lam": "[~]", "xong": "[x]", "loi": "[!]"}
    return "\n".join(f"  {icons[y.trang_thai]} {y.id}: {y.mo_ta}" for y in yc_list)
```

Nhỏ gọn (~300-500 token), không dồn JSON scene vào.

---

## 11. QUẢN LÝ CONTEXT SIZE

Ước lượng token mỗi AGENT_TURN:

```
SYSTEM_PROMPT_AGENT     ≈  500 token  (cacheable)
TOOLS_SPEC (18 schemas) ≈ 3000 token  (cacheable — không đổi giữa các step)
render_state(state)     ≈  300-500 token (thay đổi mỗi turn)
─────────────────────────────────────────
Tổng/turn               ≈ 3800-4000 token
Sau cache hit           ≈  300-500 token tính tiền (phần không cache)
```

**Quan trọng**: không bao giờ gửi `state.scene` (JSON đầy đủ) vào LLM. Chỉ gửi `state.semantic` (đã được tóm tắt sẵn). `diem_da_co` là cái duy nhất AI cần biết về scene để tham chiếu khi sinh params.

Khi `yeu_cau` quá nhiều (>15): chỉ giữ các yêu cầu `dang_lam` + `chua_lam`, các `xong` thì rút gọn còn id + mô tả ngắn.

---

## 12. DANH SÁCH TOOL — MÔ TẢ (dùng cho Router)

```
[VẼ KHỐI CƠ BẢN]
  extrude             — Vẽ hình chóp/lăng trụ/hộp/lập phương/chóp cụt từ đáy đa giác
  ve_hinh_tru         — Vẽ hình trụ (bán kính + chiều cao)
  ve_hinh_non         — Vẽ hình nón (bán kính + chiều cao)
  ve_hinh_cau         — Vẽ hình cầu (tâm + bán kính)

[LẤY THÊM ĐIỂM]
  lay_toa_do          — Thêm điểm bằng tọa độ (x, y, z) tường minh
  lay_diem            — Tạo điểm bằng phép tính: midpoint / centroid / circumcenter /
                        incenter / divide / reflect / project / intersect

[VẼ THÊM ĐƯỜNG / ĐOẠN]
  ve_canh             — Nối 2 điểm thành cạnh
  ve_duong            — Vẽ đường qua điểm: song song / vuông góc / phân giác
  ve_mat              — Vẽ mặt phẳng: qua 3 điểm / song song / vuông góc / thiết diện

[ANNOTATION]
  danh_dau_vuong_goc  — Đánh dấu góc vuông tại đỉnh
  nhan_doan           — Gán nhãn chữ cho đoạn thẳng
  nhan_goc            — Gán nhãn chữ cho góc
  dau_song_song       — Đánh dấu các cạnh song song (1-3 gạch)
  dau_bang_nhau       — Đánh dấu các cạnh bằng nhau (1-3 vạch)

[TÙY CHỈNH]
  doi_mau_canh        — Đổi màu một hoặc nhiều cạnh
  doi_mau_mat         — Đổi màu / opacity một hoặc nhiều mặt
  doi_kieu_canh       — Đổi style (solid/dashed/dotted) hoặc độ dày cạnh

[KẾT THÚC]
  DONE                — Đã vẽ xong, render scene hiện tại
```

---

## 13. JSON SCHEMA ĐẦY ĐỦ TỪNG TOOL

**Lưu ý**: mọi tool schema đều có thêm field `_yeu_cau_id` (optional) để model đánh dấu đang làm yêu cầu nào.

### Tool Registry (tổng quát)

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "tool": {
      "type": "string",
      "enum": [
        "extrude", "ve_hinh_tru", "ve_hinh_non", "ve_hinh_cau",
        "lay_toa_do", "lay_diem",
        "ve_duong", "ve_mat", "ve_canh",
        "danh_dau_vuong_goc", "nhan_doan", "nhan_goc", "dau_song_song", "dau_bang_nhau",
        "doi_mau_canh", "doi_mau_mat", "doi_kieu_canh",
        "DONE"
      ]
    },
    "params": { "type": "object" }
  },
  "required": ["tool", "params"]
}
```

---

### 1. `extrude`

```json
{
  "$id": "tool.extrude",
  "type": "object",
  "required": ["ten_day", "day_loai", "dinh_loai", "cao"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "ten_day": {
      "type": "array",
      "items": { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
      "minItems": 3,
      "maxItems": 12
    },
    "day_loai": {
      "type": "string",
      "enum": ["tam_giac_deu", "tu_giac_deu", "chu_nhat", "ngu_giac_deu", "luc_giac_deu", "tuy_y"]
    },
    "day_canh":   { "type": "number", "exclusiveMinimum": 0 },
    "day_dai":    { "type": "number", "exclusiveMinimum": 0 },
    "day_rong":   { "type": "number", "exclusiveMinimum": 0 },
    "day_toa_do": {
      "type": "array",
      "items": {
        "type": "array",
        "items": { "type": "number" },
        "minItems": 3, "maxItems": 3
      }
    },
    "dinh_loai": {
      "type": "string",
      "enum": ["apex", "translate", "scale_translate"]
    },
    "dinh_ten":      { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "dinh_ten_list": {
      "type": "array",
      "items": { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" }
    },
    "cao":   { "type": "number", "exclusiveMinimum": 0 },
    "ti_so": { "type": "number", "exclusiveMinimum": 0, "exclusiveMaximum": 1 }
  },
  "allOf": [
    {
      "if": { "properties": { "day_loai": { "enum": ["tam_giac_deu","tu_giac_deu","ngu_giac_deu","luc_giac_deu"] }}, "required": ["day_loai"] },
      "then": { "required": ["day_canh"] }
    },
    {
      "if": { "properties": { "day_loai": { "const": "chu_nhat" }}, "required": ["day_loai"] },
      "then": { "required": ["day_dai", "day_rong"] }
    },
    {
      "if": { "properties": { "day_loai": { "const": "tuy_y" }}, "required": ["day_loai"] },
      "then": { "required": ["day_toa_do"] }
    },
    {
      "if": { "properties": { "dinh_loai": { "const": "apex" }}, "required": ["dinh_loai"] },
      "then": { "required": ["dinh_ten"] }
    },
    {
      "if": { "properties": { "dinh_loai": { "enum": ["translate","scale_translate"] }}, "required": ["dinh_loai"] },
      "then": { "required": ["dinh_ten_list"] }
    },
    {
      "if": { "properties": { "dinh_loai": { "const": "scale_translate" }}, "required": ["dinh_loai"] },
      "then": { "required": ["ti_so"] }
    }
  ]
}
```

---

### 2. `ve_hinh_tru`

```json
{
  "$id": "tool.ve_hinh_tru",
  "type": "object",
  "required": ["ten_tam_day", "ten_tam_tren", "ban_kinh", "cao"],
  "properties": {
    "_yeu_cau_id":  { "type": "string" },
    "ten_tam_day":  { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "ten_tam_tren": { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "ban_kinh":     { "type": "number", "exclusiveMinimum": 0 },
    "cao":          { "type": "number", "exclusiveMinimum": 0 }
  }
}
```

---

### 3. `ve_hinh_non`

```json
{
  "$id": "tool.ve_hinh_non",
  "type": "object",
  "required": ["ten_tam_day", "ten_dinh", "ban_kinh", "cao"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "ten_tam_day": { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "ten_dinh":    { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "ban_kinh":    { "type": "number", "exclusiveMinimum": 0 },
    "cao":         { "type": "number", "exclusiveMinimum": 0 }
  }
}
```

---

### 4. `ve_hinh_cau`

```json
{
  "$id": "tool.ve_hinh_cau",
  "type": "object",
  "required": ["ten_tam", "ban_kinh"],
  "properties": {
    "_yeu_cau_id":       { "type": "string" },
    "ten_tam":           { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "ban_kinh":          { "type": "number", "exclusiveMinimum": 0 },
    "cac_diem_tren_cau": {
      "type": "array",
      "items": { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" }
    }
  }
}
```

---

### 5. `lay_toa_do`

```json
{
  "$id": "tool.lay_toa_do",
  "type": "object",
  "required": ["ten", "x", "y", "z"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "ten":   { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "x":     { "type": "number" },
    "y":     { "type": "number" },
    "z":     { "type": "number" },
    "label": { "type": "string" }
  }
}
```

---

### 6. `lay_diem`

```json
{
  "$id": "tool.lay_diem",
  "type": "object",
  "required": ["ten", "phep"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "ten":  { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "phep": {
      "type": "string",
      "enum": ["midpoint","centroid","circumcenter","incenter","divide","reflect","project","intersect"]
    },
    "cua": {
      "type": "array",
      "items": { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" }
    },
    "tu":  { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "den": { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "m":   { "type": "number", "exclusiveMinimum": 0 },
    "n":   { "type": "number", "exclusiveMinimum": 0 },
    "diem":     { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "qua_loai": { "type": "string", "enum": ["duong","mat","diem"] },
    "qua_data": {
      "oneOf": [
        { "type": "string",  "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
        { "type": "array",   "items": { "type": "string" }, "minItems": 2 }
      ]
    },
    "doi1_loai": { "type": "string", "enum": ["duong","mat"] },
    "doi1_data": { "type": "array", "items": { "type": "string" }, "minItems": 2 },
    "doi2_loai": { "type": "string", "enum": ["duong","mat"] },
    "doi2_data": { "type": "array", "items": { "type": "string" }, "minItems": 2 }
  },
  "allOf": [
    {
      "if": { "properties": { "phep": { "enum": ["midpoint","centroid","circumcenter","incenter"] }}, "required": ["phep"] },
      "then": { "required": ["cua"] }
    },
    {
      "if": { "properties": { "phep": { "const": "divide" }}, "required": ["phep"] },
      "then": { "required": ["tu","den","m","n"] }
    },
    {
      "if": { "properties": { "phep": { "enum": ["reflect","project"] }}, "required": ["phep"] },
      "then": { "required": ["diem","qua_loai","qua_data"] }
    },
    {
      "if": { "properties": { "phep": { "const": "intersect" }}, "required": ["phep"] },
      "then": { "required": ["doi1_loai","doi1_data","doi2_loai","doi2_data"] }
    }
  ]
}
```

---

### 7. `ve_duong`

```json
{
  "$id": "tool.ve_duong",
  "type": "object",
  "required": ["qua", "loai"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "qua":  { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "loai": { "type": "string", "enum": ["song_song","vuong_goc","phan_giac"] },
    "voi_loai": { "type": "string", "enum": ["duong","mat","vector"] },
    "voi_data": {
      "oneOf": [
        { "type": "array", "items": { "type": "string" }, "minItems": 2 },
        { "type": "array", "items": { "type": "number" }, "minItems": 3, "maxItems": 3 }
      ]
    },
    "goc_diem": {
      "type": "array",
      "items": { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
      "minItems": 3, "maxItems": 3
    }
  },
  "allOf": [
    {
      "if": { "properties": { "loai": { "enum": ["song_song","vuong_goc"] }}, "required": ["loai"] },
      "then": { "required": ["voi_loai","voi_data"] }
    },
    {
      "if": { "properties": { "loai": { "const": "phan_giac" }}, "required": ["loai"] },
      "then": { "required": ["goc_diem"] }
    }
  ]
}
```

---

### 8. `ve_mat`

```json
{
  "$id": "tool.ve_mat",
  "type": "object",
  "required": ["loai"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "loai": { "type": "string", "enum": ["qua_3_diem","qua_song_song","qua_vuong_goc","thiet_dien"] },
    "ba_diem": {
      "type": "array",
      "items": { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
      "minItems": 3, "maxItems": 3
    },
    "chua_duong": {
      "type": "array",
      "items": { "type": "string" }, "minItems": 2, "maxItems": 2
    },
    "song_song_voi_loai": { "type": "string", "enum": ["duong","mat"] },
    "song_song_voi_data": {
      "type": "array", "items": { "type": "string" }, "minItems": 2
    },
    "chua_loai": { "type": "string", "enum": ["diem","duong"] },
    "chua_data": {
      "oneOf": [
        { "type": "string" },
        { "type": "array", "items": { "type": "string" }, "minItems": 2, "maxItems": 2 }
      ]
    },
    "vuong_goc_voi_loai": { "type": "string", "enum": ["duong","mat"] },
    "vuong_goc_voi_data": {
      "type": "array", "items": { "type": "string" }, "minItems": 2
    },
    "cat_qua_diem": {
      "type": "array", "items": { "type": "string" }, "minItems": 1
    },
    "cat_khoi": { "type": "string" }
  },
  "allOf": [
    {
      "if": { "properties": { "loai": { "const": "qua_3_diem" }}, "required": ["loai"] },
      "then": { "required": ["ba_diem"] }
    },
    {
      "if": { "properties": { "loai": { "const": "qua_song_song" }}, "required": ["loai"] },
      "then": { "required": ["chua_duong","song_song_voi_loai","song_song_voi_data"] }
    },
    {
      "if": { "properties": { "loai": { "const": "qua_vuong_goc" }}, "required": ["loai"] },
      "then": { "required": ["chua_loai","chua_data","vuong_goc_voi_loai","vuong_goc_voi_data"] }
    },
    {
      "if": { "properties": { "loai": { "const": "thiet_dien" }}, "required": ["loai"] },
      "then": { "required": ["cat_qua_diem"] }
    }
  ]
}
```

---

### 9. `ve_canh`

```json
{
  "$id": "tool.ve_canh",
  "type": "object",
  "required": ["tu", "den"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "tu":     { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "den":    { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9'_]*$" },
    "color":  { "type": "string", "pattern": "^#[0-9a-fA-F]{6}$" },
    "style":  { "type": "string", "enum": ["solid","dashed","dotted"] },
    "do_day": { "type": "number", "exclusiveMinimum": 0 },
    "label":  { "type": "string" }
  }
}
```

---

### 10. `danh_dau_vuong_goc`

```json
{
  "$id": "tool.danh_dau_vuong_goc",
  "type": "object",
  "required": ["tai", "voi"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "tai": { "type": "string" },
    "voi": {
      "type": "array",
      "items": { "type": "string" },
      "minItems": 2, "maxItems": 2
    }
  }
}
```

---

### 11. `nhan_doan`

```json
{
  "$id": "tool.nhan_doan",
  "type": "object",
  "required": ["doan", "van_ban"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "doan": {
      "type": "array",
      "items": { "type": "string" },
      "minItems": 2, "maxItems": 2
    },
    "van_ban": { "type": "string" },
    "vi_tri":  { "type": "string", "enum": ["giua","dau","cuoi"] }
  }
}
```

---

### 12. `nhan_goc`

```json
{
  "$id": "tool.nhan_goc",
  "type": "object",
  "required": ["goc", "van_ban"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "goc": {
      "type": "array",
      "items": { "type": "string" },
      "minItems": 3, "maxItems": 3
    },
    "van_ban": { "type": "string" }
  }
}
```

---

### 13. `dau_song_song`

```json
{
  "$id": "tool.dau_song_song",
  "type": "object",
  "required": ["cac_doan", "so_gach"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "cac_doan": {
      "type": "array",
      "items": {
        "type": "array",
        "items": { "type": "string" },
        "minItems": 2, "maxItems": 2
      },
      "minItems": 2
    },
    "so_gach": { "type": "integer", "minimum": 1, "maximum": 3 }
  }
}
```

---

### 14. `dau_bang_nhau`

```json
{
  "$id": "tool.dau_bang_nhau",
  "type": "object",
  "required": ["cac_doan", "so_vach"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "cac_doan": {
      "type": "array",
      "items": {
        "type": "array", "items": { "type": "string" },
        "minItems": 2, "maxItems": 2
      },
      "minItems": 2
    },
    "so_vach": { "type": "integer", "minimum": 1, "maximum": 3 }
  }
}
```

---

### 15. `doi_mau_canh`

```json
{
  "$id": "tool.doi_mau_canh",
  "type": "object",
  "required": ["canh", "color"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "canh": {
      "type": "array",
      "items": { "type": "string" },
      "minItems": 2, "maxItems": 2
    },
    "color": { "type": "string", "pattern": "^#[0-9a-fA-F]{6}$" }
  }
}
```

---

### 16. `doi_mau_mat`

```json
{
  "$id": "tool.doi_mau_mat",
  "type": "object",
  "required": ["mat", "color"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "mat": {
      "type": "array",
      "items": { "type": "string" },
      "minItems": 3
    },
    "color":   { "type": "string", "pattern": "^#[0-9a-fA-F]{6}$" },
    "opacity": { "type": "number", "minimum": 0, "maximum": 1 }
  }
}
```

---

### 17. `doi_kieu_canh`

```json
{
  "$id": "tool.doi_kieu_canh",
  "type": "object",
  "required": ["canh"],
  "properties": {
    "_yeu_cau_id": { "type": "string" },
    "canh": {
      "type": "array",
      "items": { "type": "string" },
      "minItems": 2, "maxItems": 2
    },
    "style":  { "type": "string", "enum": ["solid","dashed","dotted"] },
    "do_day": { "type": "number", "exclusiveMinimum": 0 }
  },
  "anyOf": [
    { "required": ["style"] },
    { "required": ["do_day"] }
  ]
}
```

---

### 18. `DONE`

```json
{ "$id": "tool.DONE", "type": "object", "properties": {}, "additionalProperties": false }
```

---

## 14. TOOLS_SPEC — Convert sang OpenAI function format

```python
def make_tool_spec(tool_name: str, description: str, schema: dict) -> dict:
    return {
        "type": "function",
        "function": {
            "name": tool_name,
            "description": description,
            "parameters": schema
        }
    }

TOOLS_SPEC = [
    make_tool_spec("extrude",
        "Vẽ hình chóp/lăng trụ/hộp/lập phương/chóp cụt từ đáy đa giác. "
        "Dùng dinh_loai='apex' cho chóp, 'translate' cho lăng trụ/hộp, 'scale_translate' cho chóp cụt.",
        EXTRUDE_SCHEMA),
    make_tool_spec("ve_hinh_tru", "Vẽ hình trụ", VE_HINH_TRU_SCHEMA),
    make_tool_spec("ve_hinh_non", "Vẽ hình nón", VE_HINH_NON_SCHEMA),
    make_tool_spec("ve_hinh_cau", "Vẽ hình cầu", VE_HINH_CAU_SCHEMA),
    make_tool_spec("lay_toa_do", "Tạo điểm bằng tọa độ tường minh (x,y,z)", LAY_TOA_DO_SCHEMA),
    make_tool_spec("lay_diem",
        "Tạo điểm bằng phép tính: trung điểm, trọng tâm, tâm ngoại/nội tiếp, "
        "điểm chia đoạn, đối xứng, hình chiếu, giao điểm. "
        "Dùng phep='midpoint'/'centroid'/'circumcenter'/'incenter'/'divide'/'reflect'/'project'/'intersect'.",
        LAY_DIEM_SCHEMA),
    make_tool_spec("ve_duong",
        "Vẽ đường thẳng qua điểm: song song với đường/mặt, vuông góc, phân giác.",
        VE_DUONG_SCHEMA),
    make_tool_spec("ve_mat",
        "Vẽ mặt phẳng: qua 3 điểm, song song, vuông góc, hoặc thiết diện.",
        VE_MAT_SCHEMA),
    make_tool_spec("ve_canh", "Nối 2 điểm thành cạnh, tùy chọn màu/style/nhãn.", VE_CANH_SCHEMA),
    make_tool_spec("danh_dau_vuong_goc", "Đánh dấu góc vuông tại đỉnh.", DANH_DAU_VUONG_GOC_SCHEMA),
    make_tool_spec("nhan_doan", "Gán nhãn chữ cho đoạn thẳng.", NHAN_DOAN_SCHEMA),
    make_tool_spec("nhan_goc", "Gán nhãn chữ cho góc.", NHAN_GOC_SCHEMA),
    make_tool_spec("dau_song_song", "Đánh dấu các cạnh song song (1-3 gạch).", DAU_SONG_SONG_SCHEMA),
    make_tool_spec("dau_bang_nhau", "Đánh dấu các cạnh bằng nhau (1-3 vạch).", DAU_BANG_NHAU_SCHEMA),
    make_tool_spec("doi_mau_canh", "Đổi màu cạnh.", DOI_MAU_CANH_SCHEMA),
    make_tool_spec("doi_mau_mat", "Đổi màu/opacity mặt.", DOI_MAU_MAT_SCHEMA),
    make_tool_spec("doi_kieu_canh", "Đổi style hoặc độ dày cạnh.", DOI_KIEU_CANH_SCHEMA),
    make_tool_spec("DONE", "Đã hoàn tất tất cả yêu cầu, kết thúc và render scene.", DONE_SCHEMA),
]
```

---

## 15. VALIDATE + APPLY (Deterministic)

### Semantic Validation Rules (đầy đủ)

Trước khi generate delta, kiểm tra:

1. **Điểm tham chiếu phải tồn tại**: mọi tên điểm trong params (trừ `ten` của tool tạo điểm mới) phải có trong `state.scene.vertices`
2. **Tên điểm mới không trùng**: `ten` của `lay_toa_do`, `lay_diem` phải KHÔNG tồn tại trong `state.scene.vertices`
3. **Edge nối 2 điểm khác nhau**: `tu != den` trong `ve_canh`
4. **Face có ít nhất 3 điểm phân biệt**
5. **Intersect 2 đối tượng khác nhau**: `doi1_data != doi2_data` trong `lay_diem(phep="intersect")`
6. **Reflect/project: điểm nguồn phải khác đối tượng**: `diem` không được nằm trong `qua_data`
7. **Tool update (doi_mau_canh, doi_mau_mat, doi_kieu_canh)**: đối tượng phải đã tồn tại trong scene

### Code

```typescript
function validateAndApply(tool: string, params: any, state: AgentState): ApplyResult {
  // Lấy yeu_cau_id: từ params._yeu_cau_id, hoặc heuristic
  const yeuCauId = params._yeu_cau_id
    ?? state.semantic.yeu_cau.find(y => y.trang_thai === "dang_lam")?.id
    ?? state.semantic.yeu_cau.find(y => y.trang_thai === "chua_lam")?.id;

  // 1. Validate schema
  const schemaError = validateSchema(tool, params);
  if (schemaError) return { ok: false, error: `schema_error: ${schemaError}` };

  // 2. Validate semantic
  const semErr = validateSemantic(tool, params, state.scene);
  if (semErr) return { ok: false, error: semErr };

  // 3. Generate delta (deterministic)
  const delta = TOOL_HANDLERS[tool](params);

  // 4. Merge + dry-run resolve
  const newScene = mergeScene(state.scene, delta);
  try {
    resolveScene(newScene);
  } catch (e) {
    return { ok: false, error: `resolve_error: ${e}` };
  }

  // 5. Update semantic memory
  const newSemantic = updateSemantic(state.semantic, tool, params, yeuCauId, delta);

  // 6. Snapshot + history
  const snapshot = { scene: deepClone(newScene), semantic: deepClone(newSemantic) };
  const newHistory = [
    ...state.history,
    { step: state.step + 1, tool, params, delta, snapshot }
  ];

  return {
    ok: true,
    newState: {
      semantic: newSemantic,
      scene: newScene,
      history: newHistory,
      step: state.step + 1
    }
  };
}
```

### updateSemantic

```typescript
function updateSemantic(semantic, tool, params, yeuCauId, delta) {
  // Append điểm mới vào diem_da_co
  const newPoints = delta.vertices.map(v => v.id);
  const newDiemDaCo = [...semantic.diem_da_co, ...newPoints];

  // Cập nhật trang_thai của yêu cầu
  const newYeuCau = semantic.yeu_cau.map(y => {
    if (y.id !== yeuCauId) return y;
    return {
      ...y,
      trang_thai: "dang_lam",
      tool_da_dung: [...y.tool_da_dung, tool]
    };
  });

  return { ...semantic, yeu_cau: newYeuCau, diem_da_co: newDiemDaCo };
}
```

Lưu ý: `trang_thai` chuyển sang `"xong"` khi VALIDATE_APPLY nhận thấy không còn sub-step nào của yêu cầu đó cần làm (logic này cần định nghĩa per-tool hoặc để agent tự gọi DONE cho yêu cầu đó).

### Retry logic

Nếu validate fail, gọi lại `agent_turn` với error feedback trong user message:

```python
user_message += f"\n\nLẦN TRƯỚC LỖI: {result.error}\nParams đã sinh: {json.dumps(params)}\nHãy sửa và thử lại."
```

Tối đa 2 retry. Nếu vẫn fail → đánh dấu yêu cầu là `loi`, log lại, chuyển sang yêu cầu khác.

### Kết thúc

Khi `agent_turn` trả về `tool = "DONE"`, hoặc tất cả yêu cầu là `xong`/`loi`:
- Nếu còn yêu cầu `chua_lam` hoặc `loi` → cảnh báo cho user
- Render `state.scene`

---

## 16. CODE SKELETON HOÀN CHỈNH

```python
from openai import OpenAI
import json, os, copy
from jsonschema import validate, ValidationError

client = OpenAI(
    base_url="https://api.deepinfra.com/v1/openai",
    api_key=os.environ["DEEPINFRA_API_KEY"]
)

MODEL = "deepseek-ai/DeepSeek-V3.2"


# ======== Bước 0: Decompose ========

def decompose(de_bai: str) -> dict:
    response = client.chat.completions.create(
        model=MODEL,
        messages=[
            {"role": "system", "content": SYSTEM_DECOMPOSE},
            {"role": "user",   "content": f"Đề bài: {de_bai}"}
        ],
        response_format={"type": "json_object"},
        temperature=0.0,
    )
    return json.loads(response.choices[0].message.content)


# ======== Vòng lặp chính ========

def run_agent(de_bai: str, max_steps: int = 30) -> Scene:
    decomp = decompose(de_bai)
    state  = init_state(de_bai, decomp)

    for _ in range(max_steps):
        try:
            tool_name, params = agent_turn(state)
        except ToolCallError as e:
            log_error(state, e)
            break

        if tool_name == "DONE":
            break

        result = validate_and_apply(tool_name, params, state)
        if result.ok:
            state = result.new_state
        else:
            # retry 1 lần với error feedback
            try:
                tool_name, params = agent_turn(state, retry_feedback=result.error, retry_params=params)
                result = validate_and_apply(tool_name, params, state)
                if result.ok:
                    state = result.new_state
                else:
                    state = mark_yeu_cau_error(state, result.error)
            except ToolCallError:
                state = mark_yeu_cau_error(state, "tool_call_failed")

    # Cảnh báo nếu còn yêu cầu chưa làm
    remaining = [y for y in state.semantic["yeu_cau"] if y["trang_thai"] in ("chua_lam", "loi")]
    if remaining:
        log_warning(f"Còn {len(remaining)} yêu cầu chưa hoàn thành: {[y['mo_ta'] for y in remaining]}")

    return resolve_scene(state.scene)


# ======== Single-turn agent ========

def agent_turn(state, retry_feedback=None, retry_params=None):
    user_message = render_state(state)
    if retry_feedback:
        user_message += (
            f"\n\nLẦN TRƯỚC LỖI: {retry_feedback}"
            f"\nParams đã sinh: {json.dumps(retry_params)}"
            f"\nHãy sửa và thử lại."
        )

    response = client.chat.completions.create(
        model=MODEL,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT_AGENT},
            {"role": "user",   "content": user_message}
        ],
        tools=TOOLS_SPEC,
        tool_choice="required",
        temperature=0.0,
    )

    msg = response.choices[0].message
    if not msg.tool_calls:
        raise ToolCallError("model_did_not_call_tool")

    call = msg.tool_calls[0]
    return call.function.name, json.loads(call.function.arguments)


# ======== Validate + Apply ========

def validate_and_apply(tool_name, params, state):
    # Lấy yeu_cau_id
    yeu_cau_id = params.get("_yeu_cau_id")
    if not yeu_cau_id:
        yc = next((y for y in state.semantic["yeu_cau"] if y["trang_thai"] == "dang_lam"), None)
        if not yc:
            yc = next((y for y in state.semantic["yeu_cau"] if y["trang_thai"] == "chua_lam"), None)
        yeu_cau_id = yc["id"] if yc else None

    # 1. Schema validate
    try:
        validate(instance=params, schema=TOOL_SCHEMAS[tool_name])
    except ValidationError as e:
        return ApplyResult(ok=False, error=f"schema_error: {e.message}")

    # 2. Semantic validate
    sem_err = validate_semantic(tool_name, params, state["scene"])
    if sem_err:
        return ApplyResult(ok=False, error=sem_err)

    # 3. Generate delta (deterministic)
    delta = TOOL_HANDLERS[tool_name](params)

    # 4. Merge + dry-run resolve
    new_scene = merge_scene(state["scene"], delta)
    try:
        resolve_scene(new_scene)
    except ResolveError as e:
        return ApplyResult(ok=False, error=f"resolve_error: {e}")

    # 5. Update semantic memory
    new_semantic = update_semantic(state["semantic"], tool_name, params, yeu_cau_id, delta)

    # 6. Snapshot (deep copy) + history
    snapshot = {"scene": copy.deepcopy(new_scene), "semantic": copy.deepcopy(new_semantic)}
    new_history = state["history"] + [{
        "step": state["step"] + 1,
        "tool": tool_name,
        "params": params,
        "delta": delta,
        "snapshot": snapshot
    }]

    return ApplyResult(
        ok=True,
        new_state={
            "semantic": new_semantic,
            "scene": new_scene,
            "history": new_history,
            "step": state["step"] + 1
        }
    )
```

---

## 17. SO SÁNH DESIGN CŨ VÀ MỚI

| Aspect | Design cũ (Gemma + 2-call PLAN/EXECUTE) | Design mới (DeepSeek + function calling) |
|---|---|---|
| LLM call/step | 2 (PLAN + EXECUTE riêng) | 1 (AGENT_TURN với tool_choice) |
| Schema enforcement | Validator ngoài + retry cao | Constrained decoding native |
| Context budget | Phải tóm tắt aggressive | 128K thoải mái, không tóm |
| Decompose | Cần (model yếu) | Vẫn giữ (cho clean architecture, không phải vì model yếu) |
| Retry rate | Cao (~30%) | Thấp (~5-10%) |
| Cost/đề ước tính | $0 (local) | ~$0.01-0.03 (trước cache), ~$0.005-0.01 (sau cache) |
| Latency/step | 3-8s (local CPU/GPU) | 2-5s (API) |
| yeu_cau_id | Không có | Tường minh qua `_yeu_cau_id` trong params |
| Rollback | Không | Có (immutable snapshots mỗi step) |

---

## 18. VÀI ĐIỂM THỰC DỤNG

**Test trước khi commit**: chạy 5-10 đề thật, đo accuracy. DeepSeek V3.2 ước accuracy schema-conformance >95% với function calling. Nếu thấp hơn → cần nâng lên V4 Pro hoặc thêm few-shot examples.

**Cache prompt**: system prompt + TOOLS_SPEC không đổi giữa các step → hoàn toàn cacheable. Có thể giảm 80% cost input với DeepInfra context caching.

**Fallback model**: nếu V3.2 fail trên đề khó, retry với V4 Pro hoặc Qwen3.5-397B. Thiết kế abstraction layer để swap model là 1 dòng config.

**Logging đầy đủ**: lưu mọi tool_call + state để debug. Đây là agent loop, lỗi thường ở tầng ngữ nghĩa chứ không phải syntax.

**Snapshot & rollback**: mỗi step lưu deep copy `{scene, semantic}`. Rollback về step k: `state = {**history[k].snapshot, history: history[:k+1], step: k}`. Với ~30 step và scene vài KB/step, tổng memory <1MB.

**Few-shot là vô giá**: với mỗi tool, chuẩn bị 2-3 ví dụ `(yeu_cau_mo_ta → params)` thực tế trong SYSTEM_PROMPT_AGENT. Đây là phần tăng accuracy lớn nhất, lớn hơn cả tuning prompt hay nâng model.

**Why gộp PLAN+EXECUTE thành 1 call**: Tách PLAN khỏi EXECUTE (design cũ) giúp router không phải nghĩ "tool nào + params nào" cùng lúc — nhưng tradeoff là thêm 1 LLM call/step (~30% chậm hơn). Với DeepSeek + function calling, constrained decoding đã xử lý vấn đề params sai, nên gộp lại thành 1 call mà không mất accuracy.
