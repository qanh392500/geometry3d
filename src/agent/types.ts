export type TrangThai = 'chua_lam' | 'dang_lam' | 'xong' | 'loi';

export interface YeuCau {
  readonly id: string;
  readonly mo_ta: string;
  readonly trang_thai: TrangThai;
  readonly tool_da_dung: readonly string[];
  readonly error?: string;
}

export interface SemanticMemory {
  readonly de_bai_goc: string;
  readonly yeu_cau: readonly YeuCau[];
  readonly diem_da_co: readonly string[];
  readonly ghi_chu: string;
}

export interface AgentScene {
  readonly vertices: readonly Record<string, unknown>[];
  readonly edges: readonly Record<string, unknown>[];
  readonly faces: readonly Record<string, unknown>[];
  readonly annotations: readonly Record<string, unknown>[];
}

export interface Snapshot {
  readonly scene: AgentScene;
  readonly semantic: SemanticMemory;
}

export interface HistoryEntry {
  readonly step: number;
  readonly tool: string;
  readonly params: Record<string, unknown>;
  readonly delta: Delta;
  readonly yeu_cau_id_dung: string | null;
  readonly snapshot: Snapshot;
}

export interface AgentState {
  readonly semantic: SemanticMemory;
  readonly scene: AgentScene;
  readonly history: readonly HistoryEntry[];
  readonly step: number;
}

export interface Delta {
  vertices: Record<string, unknown>[];
  edges: Record<string, unknown>[];
  faces: Record<string, unknown>[];
  annotations: Record<string, unknown>[];
}

export type ToolHandler = (params: Record<string, unknown>) => Delta;

export interface ApplyResult {
  ok: boolean;
  error?: string;
  newState?: AgentState;
}

export interface DecomposeOutput {
  yeu_cau: Array<{ id: string; mo_ta: string }>;
  diem_dac_biet: string[];
  ghi_chu: string;
}
