import { produce } from 'immer';
import type {
  AgentState, SemanticMemory, AgentScene, HistoryEntry,
  Snapshot, YeuCau, Delta, DecomposeOutput,
} from './types';

export function emptyScene(): AgentScene {
  return { vertices: [], edges: [], faces: [], annotations: [] };
}

export function initState(de_bai: string, decomp: DecomposeOutput): AgentState {
  const yeu_cau: YeuCau[] = decomp.yeu_cau.map(y => ({
    id: y.id,
    mo_ta: y.mo_ta,
    trang_thai: 'chua_lam',
    tool_da_dung: [],
  }));
  const semantic: SemanticMemory = {
    de_bai_goc: de_bai,
    yeu_cau,
    diem_da_co: [],
    ghi_chu: decomp.ghi_chu ?? '',
  };
  return { semantic, scene: emptyScene(), history: [], step: 0 };
}

export function mergeScene(scene: AgentScene, delta: Delta): AgentScene {
  return {
    vertices: [...scene.vertices, ...delta.vertices],
    edges: [...scene.edges, ...delta.edges],
    faces: [...scene.faces, ...delta.faces],
    annotations: [...scene.annotations, ...delta.annotations],
  };
}

export function updateSemantic(
  semantic: SemanticMemory,
  tool: string,
  yeuCauId: string | null,
  xongFlag: boolean,
  delta: Delta,
): SemanticMemory {
  return produce(semantic, draft => {
    const newPoints = delta.vertices.map(v => (v as { id: string }).id);
    for (const p of newPoints) {
      if (!draft.diem_da_co.includes(p)) {
        (draft.diem_da_co as string[]).push(p);
      }
    }
    if (yeuCauId) {
      const yc = draft.yeu_cau.find(y => y.id === yeuCauId);
      if (yc) {
        if (xongFlag) {
          yc.trang_thai = 'xong';
        } else if (yc.trang_thai === 'chua_lam') {
          yc.trang_thai = 'dang_lam';
        }
        (yc.tool_da_dung as string[]).push(tool);
      }
    }
  });
}

export function appendHistory(
  state: AgentState,
  entry: Omit<HistoryEntry, 'snapshot'>,
  newScene: AgentScene,
  newSemantic: SemanticMemory,
): AgentState {
  const snapshot: Snapshot = { scene: newScene, semantic: newSemantic };
  const newEntry: HistoryEntry = { ...entry, snapshot };
  return {
    semantic: newSemantic,
    scene: newScene,
    history: [...state.history, newEntry],
    step: entry.step,
  };
}

export function markYeuCauError(
  state: AgentState,
  yeuCauId: string | null,
  err: string,
): AgentState {
  if (!yeuCauId) return state;
  return produce(state, draft => {
    const yc = draft.semantic.yeu_cau.find(y => y.id === yeuCauId);
    if (yc) { yc.trang_thai = 'loi'; (yc as { error?: string }).error = err; }
  });
}

export function rollbackToStep(state: AgentState, step: number): AgentState {
  if (step < 0 || step > state.step) {
    throw new Error(`Step ${step} ngoài phạm vi [0, ${state.step}]`);
  }
  if (step === 0) {
    return produce(state, draft => {
      for (const yc of draft.semantic.yeu_cau) {
        yc.trang_thai = 'chua_lam';
        (yc as { tool_da_dung: string[] }).tool_da_dung = [];
        (yc as { error?: string }).error = undefined;
      }
      (draft.semantic as { diem_da_co: string[] }).diem_da_co = [];
      (draft as { scene: AgentScene }).scene = emptyScene();
      (draft as { history: HistoryEntry[] }).history = [];
      draft.step = 0;
    });
  }
  const entry = state.history[step - 1];
  return {
    semantic: entry.snapshot.semantic,
    scene: entry.snapshot.scene,
    history: state.history.slice(0, step) as HistoryEntry[],
    step,
  };
}

export function resolveYeuCauId(
  state: AgentState,
  fromParams: string | undefined,
): string | null {
  if (fromParams) return fromParams;
  const dang = state.semantic.yeu_cau.find(y => y.trang_thai === 'dang_lam');
  if (dang) return dang.id;
  const chua = state.semantic.yeu_cau.find(y => y.trang_thai === 'chua_lam');
  return chua?.id ?? null;
}
