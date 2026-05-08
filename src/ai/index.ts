import type { Scene } from '../types';
import { EDIT_TOOLS, applyToolCalls } from './editTools';

const MODEL_URL = 'https://api.deepinfra.com/v1/openai/chat/completions';
const MODEL_ID  = 'deepseek-ai/DeepSeek-V3.2';

const SCENE_SCHEMA = {
  type: 'object',
  properties: {
    vertices: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          x: { type: 'number' },
          y: { type: 'number' },
          z: { type: 'number' },
          compute: { type: 'string' },
          of: { type: 'array', items: { type: 'string' } },
          from: { type: 'string' },
          to: { type: 'string' },
          vector: { type: 'array', items: { type: 'number' } },
          point: { type: 'string' },
          plane: { type: 'array', items: { type: 'string' } },
          line: { type: 'array', items: { type: 'string' } },
          line1: { type: 'array', items: { type: 'string' } },
          line2: { type: 'array', items: { type: 'string' } },
          edge: { type: 'array', items: { type: 'string' } },
          face: { type: 'array', items: { type: 'string' } },
          base: { type: 'array', items: { type: 'string' } },
          height: { type: 'number' },
          m: { type: 'number' },
          n: { type: 'number' },
          t: { type: 'number' },
          k: { type: 'number' },
          center: { type: 'string' },
          radius: { type: 'number' },
          angle: { type: 'number' },
          plane_normal: { type: 'array', items: { type: 'number' } },
          axis_point: { type: 'string' },
          axis_dir: { type: 'array', items: { type: 'number' } },
          label: { type: 'string' },
          label_offset: { type: 'array', items: { type: 'number' } },
          show_label: { type: 'boolean' },
        },
        required: ['id'],
        additionalProperties: false,
      },
    },
    edges: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
          style: { type: 'string', enum: ['solid', 'dashed', 'dotted'] },
          color: { type: 'string' },
          width: { type: 'number' },
          label: { type: 'string' },
          label_offset: { type: 'number' },
          arrow: { type: 'boolean' },
        },
        required: ['from', 'to'],
        additionalProperties: false,
      },
    },
    faces: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          vertices: { type: 'array', items: { type: 'string' } },
          opacity: { type: 'number' },
          color: { type: 'string' },
          side: { type: 'string', enum: ['front', 'back', 'double'] },
        },
        required: ['vertices'],
        additionalProperties: false,
      },
    },
    annotations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          a: { type: 'string' },
          vertex: { type: 'string' },
          b: { type: 'string' },
          label: { type: 'string' },
          radius: { type: 'number' },
          from: { type: 'string' },
          to: { type: 'string' },
          side: { type: 'number' },
          edge: { type: 'array', items: { type: 'string' } },
          count: { type: 'number' },
          rank: { type: 'number' },
          center: { type: 'string' },
          from_angle: { type: 'number' },
          to_angle: { type: 'number' },
          plane_normal: { type: 'array', items: { type: 'number' } },
          style: { type: 'string' },
          color: { type: 'string' },
        },
        required: ['type'],
        additionalProperties: false,
      },
    },
    camera: {
      type: 'object',
      properties: {
        azimuth: { type: 'number' },
        elevation: { type: 'number' },
        distance: { type: 'number' },
        target: { type: 'array', items: { type: 'number' } },
      },
      additionalProperties: false,
    },
  },
  required: ['vertices', 'edges', 'faces', 'annotations'],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `Bạn là engine sinh JSON mô tả hình học không gian 3D cho học sinh lớp 12 Việt Nam.

NHIỆM VỤ: Khi nhận mô tả bài toán, hãy trả về ĐÚNG MỘT đối tượng JSON theo schema sau. Không có text nào khác ngoài JSON.

SCHEMA:
{
  "vertices": [ ...Vertex ],
  "edges":    [ ...Edge ],
  "faces":    [ ...Face ],
  "annotations": [ ...Annotation ],
  "camera": { "azimuth": number, "elevation": number }
}

VERTEX có 2 dạng:
1. Tường minh:  { "id": "A", "x": 0, "y": 0, "z": 0 }
2. Tính toán:   { "id": "H", "compute": "<type>", ...args }

CÁC COMPUTE TYPES HỢP LỆ:
- midpoint:              { "of": ["P1","P2"] }
- divide_segment:        { "from":"P1", "to":"P2", "m":1, "n":2 }
- translate:             { "from":"P", "vector":[dx,dy,dz] }
- reflect_over_plane:    { "point":"P", "plane":["A","B","C"] }
- reflect_over_line:     { "point":"P", "line":["A","B"] }
- rotate:                { "point":"P", "axis_point":"O", "axis_dir":[x,y,z], "angle":90 }
- scale_from:            { "point":"P", "center":"O", "k":2 }
- foot_to_plane:         { "from":"P", "plane":["A","B","C"] }
- foot_to_line:          { "from":"P", "line":["A","B"] }
- intersect_line_plane:  { "line":["A","B"], "plane":["C","D","E"] }
- intersect_line_line:   { "line1":["A","B"], "line2":["C","D"] }
- intersect_edge_face:   { "edge":["A","B"], "face":["C","D","E","F"] }
- circumcenter:          { "of":["A","B","C"] }
- centroid:              { "of":["A","B","C"] }
- incenter:              { "of":["A","B","C"] }
- apex_regular:          { "base":["A","B","C","D"], "height":3 }
- sphere_center:         { "of":["A","B","C","D","S"] }
- on_circle:             { "center":"O", "radius":2, "angle":0, "plane_normal":[0,1,0] }
- along_edge:            { "from":"A", "to":"B", "t":0.5 }

EDGE:
{ "from":"A", "to":"B", "style":"solid"|"dashed"|"dotted", "color":"#hex", "label":"text" }

QUY TẮC STYLE CHO CẠNH:
- Cạnh nhìn thấy được: "solid"
- Cạnh bị che khuất (phía sau): "dashed"
- Đường phụ (đường cao, đường kẻ thêm): "dashed" + color khác
- Đường kẻ không phải cạnh của hình (trục, đường tham chiếu): "dotted"

FACE:
{ "vertices":["A","B","C","D"], "opacity":0.1, "color":"#hex" }
- Liệt kê đỉnh theo thứ tự chiều kim đồng hồ khi nhìn từ ngoài vào
- opacity thường 0.08~0.15 để nhìn xuyên qua được

ANNOTATION TYPES HỢP LỆ:
- right_angle_mark: { "type":"right_angle_mark", "a":"P1", "vertex":"V", "b":"P2" }
- angle_mark:       { "type":"angle_mark", "a":"P1", "vertex":"V", "b":"P2", "label":"α" }
- distance_label:   { "type":"distance_label", "from":"A", "to":"B", "label":"a" }
- tick_mark:        { "type":"tick_mark", "edge":["A","B"], "count":1 }
- parallel_mark:    { "type":"parallel_mark", "edge":["A","B"], "rank":1 }
- arc_sector:       { "type":"arc_sector", "center":"O", "radius":1, "from_angle":0, "to_angle":180, "plane_normal":[0,1,0], "style":"dashed" }

QUY TẮC TỌA ĐỘ:
- Y = chiều cao (lên trên)
- Đáy của hình nằm tại Y=0
- Hình được căn giữa quanh gốc tọa độ
- Chọn kích thước hợp lý (cạnh 1~4 đơn vị)

CAMERA:
- azimuth: góc xoay ngang (0~360°), chọn để thấy rõ nhất các cạnh quan trọng
- elevation: góc nhìn từ trên xuống (10~45°)

Chỉ trả về JSON. Không giải thích. Không markdown. Không \`\`\`json. Không suy nghĩ (no thinking).`;

const EDIT_SYSTEM_PROMPT = `Bạn là engine chỉnh sửa hình học không gian 3D. Bạn có các tool sau để chỉnh sửa scene:

- add_vertex / remove_vertex: thêm/xóa đỉnh (dùng compute type nếu cần: midpoint, foot_to_line, intersect_line_line, v.v.)
- add_edge / remove_edge / update_edge: thêm/xóa/sửa cạnh
- add_annotation / remove_annotation: thêm/xóa annotation
- update_camera: thay đổi góc nhìn
- rebuild_scene: dùng khi thay đổi phức tạp (đổi loại hình, thay đổi nhiều đỉnh cùng lúc, v.v.)

CHIẾN LƯỢC:
- Thao tác đơn giản (đổi màu, thêm 1 cạnh, xóa 1 điểm, lấy trung điểm, tìm giao điểm): gọi 1-2 tool cụ thể.
- Thay đổi cấu trúc lớn: gọi rebuild_scene với scene hoàn chỉnh.

Khi add_vertex với compute type, dùng đúng schema:
- Trung điểm: { "id":"M", "compute":"midpoint", "of":["A","B"] }
- Giao điểm 2 đường: { "id":"O", "compute":"intersect_line_line", "line1":["A","B"], "line2":["C","D"] }
- Chân đường cao: { "id":"H", "compute":"foot_to_plane", "from":"S", "plane":["A","B","C"] }
- Điểm chia: { "id":"E", "compute":"divide_segment", "from":"A", "to":"B", "m":1, "n":2 }

Tọa độ: Y = chiều cao, đáy tại Y=0.`;

export function buildInput(description: string): string {
  return `[system]\n${SYSTEM_PROMPT}\n\n[user]\nBÀI TOÁN: ${description}`;
}

async function streamJSON(
  response: Response,
  onChunk?: (tokenCount: number) => void,
): Promise<{ text: string; tokenCount: number }> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let accumulated = '';
  let tokenCount = 0;
  let doneSignal = false;

  while (!doneSignal) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    for (const line of chunk.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') { doneSignal = true; break; }
      try {
        const json = JSON.parse(payload);
        const text: string = json?.choices?.[0]?.delta?.content ?? '';
        if (text) { accumulated += text; tokenCount++; onChunk?.(tokenCount); }
        const serverTokens: number = json?.usage?.completion_tokens ?? 0;
        if (serverTokens > 0) { tokenCount = serverTokens; onChunk?.(tokenCount); }
      } catch { /* bỏ qua */ }
    }
  }
  return { text: accumulated, tokenCount };
}

async function streamToolCalls(
  response: Response,
  onChunk?: (tokenCount: number) => void,
): Promise<{ calls: Array<{ name: string; arguments: string }>; tokenCount: number }> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  // accumulate tool call argument chunks keyed by index
  const toolArgs: Record<number, { name: string; arguments: string }> = {};
  let tokenCount = 0;
  let doneSignal = false;

  while (!doneSignal) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    for (const line of chunk.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') { doneSignal = true; break; }
      try {
        const json = JSON.parse(payload);
        const delta = json?.choices?.[0]?.delta;
        if (delta?.tool_calls) {
          for (const tc of delta.tool_calls) {
            const idx: number = tc.index ?? 0;
            if (!toolArgs[idx]) toolArgs[idx] = { name: '', arguments: '' };
            if (tc.function?.name) toolArgs[idx].name += tc.function.name;
            if (tc.function?.arguments) {
              toolArgs[idx].arguments += tc.function.arguments;
              tokenCount++;
              onChunk?.(tokenCount);
            }
          }
        }
        const serverTokens: number = json?.usage?.completion_tokens ?? 0;
        if (serverTokens > 0) { tokenCount = serverTokens; onChunk?.(tokenCount); }
      } catch { /* bỏ qua */ }
    }
  }

  const calls = Object.values(toolArgs).filter(t => t.name);
  return { calls, tokenCount };
}

export async function callAI(
  apiKey: string,
  description: string,
  onChunk?: (tokenCount: number) => void,
  currentScene?: Scene | null,
): Promise<Scene> {
  const isEdit = !!currentScene;
  console.log('[AI]', isEdit ? 'Edit mode (Function Calling)' : 'New scene (Structured Output)');

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };

  // ── EDIT MODE: Function Calling ──────────────────────────────────────────
  if (isEdit) {
    const userContent = `JSON HIỆN TẠI:\n${JSON.stringify(currentScene)}\n\nYÊU CẦU: ${description}`;
    const response = await fetch(MODEL_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: MODEL_ID,
        messages: [
          { role: 'system', content: EDIT_SYSTEM_PROMPT },
          { role: 'user',   content: userContent },
        ],
        tools: EDIT_TOOLS,
        tool_choice: 'required',
        stream: true,
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`DeepInfra API lỗi ${response.status}: ${errText.slice(0, 200)}`);
    }

    const { calls, tokenCount } = await streamToolCalls(response, onChunk);
    console.log('[AI] Tool calls:', calls.map(c => c.name), '| tokens:', tokenCount);

    if (calls.length === 0) throw new Error('AI không trả về tool call nào');
    return applyToolCalls(currentScene, calls);
  }

  // ── NEW SCENE: Structured Output ─────────────────────────────────────────
  const response = await fetch(MODEL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: MODEL_ID,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user',   content: `BÀI TOÁN: ${description}` },
      ],
      stream: true,
      temperature: 0.4,
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'Scene', strict: true, schema: SCENE_SCHEMA },
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`DeepInfra API lỗi ${response.status}: ${errText.slice(0, 200)}`);
  }

  const { text, tokenCount } = await streamJSON(response, onChunk);
  console.log('[AI] Stream xong — tokens:', tokenCount, '| ký tự:', text.length);
  console.log(text);
  console.log('========== END ==========');

  const clean = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
  try {
    return JSON.parse(clean) as Scene;
  } catch {
    const match = clean.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]) as Scene;
    throw new Error('AI không trả về JSON hợp lệ: ' + clean.slice(0, 200));
  }
}
