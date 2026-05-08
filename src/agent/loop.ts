import type { AgentState, ApplyResult, DecomposeOutput, Delta } from './types';
import {
  initState, mergeScene, updateSemantic, appendHistory,
  markYeuCauError, resolveYeuCauId,
} from './state';
import { validateSemantic } from './validate';
import { TOOL_HANDLERS } from './handlers';
import { TOOLS_SPEC, TOOL_SCHEMAS } from './schemas';
import { SYSTEM_DECOMPOSE, SYSTEM_PROMPT_AGENT, renderState } from './prompts';
import type { Scene } from '../types';

const MODEL_URL = 'https://api.deepinfra.com/v1/openai/chat/completions';
const MODEL_ID  = 'deepseek-ai/DeepSeek-V3.2';
const MAX_STEPS = 30;
const MAX_RETRY_PER_STEP = 2;

// ─── Schema validator (lightweight, no external lib) ─────────────────────────

function validateSchema(tool: string, params: Record<string, unknown>): string | null {
  const schema = TOOL_SCHEMAS[tool];
  if (!schema) return `Tool '${tool}' không tồn tại`;
  const required = (schema.required as string[] | undefined) ?? [];
  for (const field of required) {
    if (params[field] === undefined || params[field] === null) {
      return `Thiếu field bắt buộc: '${field}'`;
    }
  }
  return null;
}

// ─── Single agent turn ────────────────────────────────────────────────────────

async function agentTurn(
  apiKey: string,
  state: AgentState,
  retryFeedback?: string,
  retryParams?: Record<string, unknown>,
): Promise<{ toolName: string; params: Record<string, unknown> }> {
  let userMessage = renderState(state);
  if (retryFeedback) {
    userMessage += `\n\n⚠️ LẦN TRƯỚC LỖI:\n${retryFeedback}\n\nParams đã sinh:\n${JSON.stringify(retryParams, null, 2)}\n\nHãy phân tích lỗi và sinh params CHÍNH XÁC theo schema lần này.`;
  }

  const response = await fetch(MODEL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: MODEL_ID,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT_AGENT },
        { role: 'user',   content: userMessage },
      ],
      tools: TOOLS_SPEC,
      tool_choice: 'required',
      temperature: 0.0,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`DeepInfra API lỗi ${response.status}: ${err.slice(0, 200)}`);
  }

  const data = await response.json() as {
    choices: Array<{ message: { tool_calls?: Array<{ function: { name: string; arguments: string } }> } }>
  };
  const toolCalls = data.choices[0]?.message?.tool_calls;
  if (!toolCalls || toolCalls.length === 0) {
    throw new Error('Model không gọi tool dù tool_choice=required');
  }

  const call = toolCalls[0];
  let params: Record<string, unknown>;
  try {
    params = JSON.parse(call.function.arguments) as Record<string, unknown>;
  } catch (e) {
    throw new Error(`Params không phải JSON hợp lệ: ${e}`);
  }

  return { toolName: call.function.name, params };
}

// ─── Validate and apply ───────────────────────────────────────────────────────

function validateAndApply(
  tool: string,
  rawParams: Record<string, unknown>,
  state: AgentState,
): ApplyResult {
  // Tách meta fields
  const params = { ...rawParams };
  const yeuCauIdFromParams = params._yeu_cau_id as string | undefined;
  const xongFlag = !!(params._xong);
  delete params._yeu_cau_id;
  delete params._xong;

  const yeuCauId = resolveYeuCauId(state, yeuCauIdFromParams);

  // 1. Schema validate
  const schemaErr = validateSchema(tool, params);
  if (schemaErr) return { ok: false, error: `schema_error: ${schemaErr}` };

  // 2. Semantic validate
  const semErr = validateSemantic(tool, params, state.scene);
  if (semErr) return { ok: false, error: `semantic_error: ${semErr}` };

  // 3. Generate delta
  const handler = TOOL_HANDLERS[tool];
  if (!handler) return { ok: false, error: `handler_error: không có handler cho tool '${tool}'` };

  let delta: Delta;
  try {
    delta = handler(params);
  } catch (e) {
    return { ok: false, error: `handler_error: ${e}` };
  }

  // 4. Apply delta mutations for update tools
  let patchedScene = mergeScene(state.scene, delta);
  if (tool === 'doi_mau_canh') {
    const canh = params.canh as string[];
    patchedScene = {
      ...patchedScene,
      edges: patchedScene.edges.map(e => {
        const edge = e as { from: string; to: string; color?: string };
        if ((edge.from === canh[0] && edge.to === canh[1]) ||
            (edge.from === canh[1] && edge.to === canh[0])) {
          return { ...edge, color: params.color };
        }
        return e;
      }),
    };
  }
  if (tool === 'doi_kieu_canh') {
    const canh = params.canh as string[];
    patchedScene = {
      ...patchedScene,
      edges: patchedScene.edges.map(e => {
        const edge = e as { from: string; to: string };
        if ((edge.from === canh[0] && edge.to === canh[1]) ||
            (edge.from === canh[1] && edge.to === canh[0])) {
          return { ...edge, ...(params.style ? { style: params.style } : {}), ...(params.do_day ? { width: params.do_day } : {}) };
        }
        return e;
      }),
    };
  }
  if (tool === 'doi_mau_mat') {
    const mat = params.mat as string[];
    patchedScene = {
      ...patchedScene,
      faces: patchedScene.faces.map(f => {
        const face = f as { vertices?: string[] };
        if (face.vertices && mat.every(v => face.vertices!.includes(v))) {
          return { ...face, ...(params.color ? { color: params.color } : {}), ...(params.opacity !== undefined ? { opacity: params.opacity } : {}) };
        }
        return f;
      }),
    };
  }

  // 5. Update semantic
  const newSemantic = updateSemantic(state.semantic, tool, yeuCauId, xongFlag, delta);

  // 6. Append history + snapshot
  const newState = appendHistory(
    state,
    { step: state.step + 1, tool, params, delta, yeu_cau_id_dung: yeuCauId },
    patchedScene,
    newSemantic,
  );

  return { ok: true, newState };
}

// ─── Decompose ────────────────────────────────────────────────────────────────

async function decompose(apiKey: string, de_bai: string): Promise<DecomposeOutput> {
  const response = await fetch(MODEL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: MODEL_ID,
      messages: [
        { role: 'system', content: SYSTEM_DECOMPOSE },
        { role: 'user',   content: `ĐỀ BÀI: ${de_bai}` },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.0,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Decompose API lỗi ${response.status}: ${err.slice(0, 200)}`);
  }

  const data = await response.json() as { choices: Array<{ message: { content: string } }> };
  const raw = data.choices[0]?.message?.content ?? '{}';
  const parsed = JSON.parse(raw) as DecomposeOutput;
  if (!parsed.yeu_cau || !Array.isArray(parsed.yeu_cau)) {
    throw new Error('Decompose không trả về yeu_cau hợp lệ');
  }
  return parsed;
}

// ─── Convert AgentScene → Scene ──────────────────────────────────────────────

function agentSceneToScene(agentScene: AgentState['scene']): Scene {
  return {
    vertices: agentScene.vertices as unknown as Scene['vertices'],
    edges: agentScene.edges as unknown as Scene['edges'],
    faces: (agentScene.faces as Array<Record<string, unknown>>).filter(
      f => !f.compute
    ) as unknown as Scene['faces'],
    annotations: agentScene.annotations as unknown as Scene['annotations'],
  };
}

// ─── Main agent loop ──────────────────────────────────────────────────────────

export interface AgentProgress {
  step: number;
  tool: string;
  yeuCauId: string | null;
  ok: boolean;
  error?: string;
  semanticSnapshot: AgentState['semantic'];
  sceneSnapshot?: Scene;
}

export async function runAgent(
  apiKey: string,
  de_bai: string,
  onProgress?: (p: AgentProgress) => void,
): Promise<{ scene: Scene; state: AgentState }> {
  // Bước 0: decompose
  let decomp: DecomposeOutput;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      decomp = await decompose(apiKey, de_bai);
      break;
    } catch (e) {
      if (attempt === 1) throw new Error(`Decompose thất bại: ${e}`);
    }
  }

  let state = initState(de_bai, decomp!);

  for (let stepIdx = 0; stepIdx < MAX_STEPS; stepIdx++) {
    // Kiểm tra dừng sớm
    if (state.semantic.yeu_cau.every(y => y.trang_thai === 'xong' || y.trang_thai === 'loi')) break;

    let lastError: string | undefined;
    let lastParams: Record<string, unknown> | undefined;
    let applied = false;

    for (let attempt = 0; attempt <= MAX_RETRY_PER_STEP; attempt++) {
      let toolName: string;
      let params: Record<string, unknown>;

      try {
        ({ toolName, params } = await agentTurn(
          apiKey, state,
          attempt > 0 ? lastError : undefined,
          attempt > 0 ? lastParams : undefined,
        ));
      } catch (e) {
        lastError = `tool_call_error: ${e}`;
        lastParams = undefined;
        continue;
      }

      if (toolName === 'DONE') {
        onProgress?.({ step: state.step + 1, tool: 'DONE', yeuCauId: null, ok: true, semanticSnapshot: state.semantic });
        const scene = agentSceneToScene(state.scene);
        return { scene, state };
      }

      const result = validateAndApply(toolName, params, state);

      if (result.ok) {
        state = result.newState!;
        applied = true;
        onProgress?.({
          step: state.step,
          tool: toolName,
          yeuCauId: (params._yeu_cau_id as string | undefined) ?? null,
          ok: true,
          semanticSnapshot: state.semantic,
          sceneSnapshot: agentSceneToScene(state.scene),
        });
        break;
      } else {
        lastError = result.error;
        lastParams = params;
        onProgress?.({
          step: state.step + 1,
          tool: toolName,
          yeuCauId: (params._yeu_cau_id as string | undefined) ?? null,
          ok: false,
          error: result.error,
          semanticSnapshot: state.semantic,
        });
      }
    }

    if (!applied) {
      // Mark yêu cầu đang làm là lỗi
      const yc = state.semantic.yeu_cau.find(y => y.trang_thai === 'dang_lam')
                ?? state.semantic.yeu_cau.find(y => y.trang_thai === 'chua_lam');
      const ycId = lastParams?._yeu_cau_id as string | undefined ?? yc?.id ?? null;
      state = markYeuCauError(state, ycId, lastError ?? 'unknown');
    }
  }

  const scene = agentSceneToScene(state.scene);
  return { scene, state };
}
