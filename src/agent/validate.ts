import type { AgentScene } from './types';

type P = Record<string, unknown>;

// ─── Ref extractors ──────────────────────────────────────────────────────────

function extractLayDiemRefs(p: P): string[] {
  const refs: string[] = [];
  if (p.cua) refs.push(...(p.cua as string[]));
  if (p.tu)  refs.push(p.tu as string);
  if (p.den) refs.push(p.den as string);
  if (p.diem) refs.push(p.diem as string);
  const qd = p.qua_data;
  if (typeof qd === 'string') refs.push(qd);
  else if (Array.isArray(qd)) refs.push(...(qd as string[]));
  if (p.doi1_data) refs.push(...(p.doi1_data as string[]));
  if (p.doi2_data) refs.push(...(p.doi2_data as string[]));
  return refs;
}

function extractVeMatRefs(p: P): string[] {
  const refs: string[] = [];
  for (const key of ['ba_diem', 'chua_duong', 'song_song_voi_data', 'vuong_goc_voi_data', 'cat_qua_diem']) {
    const v = p[key];
    if (Array.isArray(v)) refs.push(...(v as string[]));
  }
  const cd = p.chua_data;
  if (typeof cd === 'string') refs.push(cd);
  else if (Array.isArray(cd)) refs.push(...(cd as string[]));
  return refs;
}

const TOOL_REFS: Record<string, (p: P) => string[]> = {
  extrude:             () => [],
  ve_hinh_tru:         () => [],
  ve_hinh_non:         () => [],
  ve_hinh_cau:         () => [],
  lay_toa_do:          () => [],
  lay_diem:            (p) => extractLayDiemRefs(p),
  ve_duong:            (p) => {
    const refs = [p.qua as string];
    const vd = p.voi_data;
    if (Array.isArray(vd) && vd.length > 0 && typeof vd[0] === 'string') refs.push(...(vd as string[]));
    if (p.goc_diem) refs.push(...(p.goc_diem as string[]));
    return refs;
  },
  ve_mat:              (p) => extractVeMatRefs(p),
  ve_canh:             (p) => [p.tu as string, p.den as string],
  danh_dau_vuong_goc:  (p) => [p.tai as string, ...((p.voi as string[]) ?? [])],
  nhan_doan:           (p) => (p.doan as string[]) ?? [],
  nhan_goc:            (p) => (p.goc as string[]) ?? [],
  dau_song_song:       (p) => (p.cac_doan as string[][]).flat(),
  dau_bang_nhau:       (p) => (p.cac_doan as string[][]).flat(),
  doi_mau_canh:        (p) => p.canh as string[],
  doi_mau_mat:         (p) => p.mat as string[],
  doi_kieu_canh:       (p) => p.canh as string[],
  DONE:                () => [],
};

const TOOL_NEW_POINT: Record<string, (p: P) => string | null> = {
  lay_toa_do: (p) => p.ten as string,
  lay_diem:   (p) => p.ten as string,
  ve_hinh_tru: () => null,
  ve_hinh_non: () => null,
  ve_hinh_cau: () => null,
  extrude: () => null, // check riêng
  ...(Object.fromEntries(
    ['ve_duong','ve_mat','ve_canh','danh_dau_vuong_goc','nhan_doan','nhan_goc',
     'dau_song_song','dau_bang_nhau','doi_mau_canh','doi_mau_mat','doi_kieu_canh','DONE']
    .map(t => [t, () => null])
  )),
};

// ─── Main validator ──────────────────────────────────────────────────────────

export function validateSemantic(tool: string, params: P, scene: AgentScene): string | null {
  const existingPoints = new Set(scene.vertices.map(v => (v as { id: string }).id));

  // Rule 1: điểm tham chiếu phải tồn tại
  const extractor = TOOL_REFS[tool];
  if (extractor) {
    for (const ref of extractor(params)) {
      if (!existingPoints.has(ref)) {
        return `Điểm '${ref}' chưa tồn tại. Điểm có sẵn: ${[...existingPoints].sort().join(', ')}`;
      }
    }
  }

  // Rule 2: tên điểm mới không trùng
  const newPointFn = TOOL_NEW_POINT[tool];
  if (newPointFn) {
    const newName = newPointFn(params);
    if (newName && existingPoints.has(newName)) {
      return `Điểm '${newName}' đã tồn tại, không thể tạo lại`;
    }
  }

  // Rule 3: per-tool specific
  return validateSpecific(tool, params, scene);
}

function validateSpecific(tool: string, params: P, scene: AgentScene): string | null {
  if (tool === 've_canh') {
    if (params.tu === params.den) return 'Cạnh phải nối 2 điểm khác nhau';
  }

  if (tool === 'lay_diem') {
    const phep = params.phep as string;
    if (phep === 'midpoint') {
      const cua = params.cua as string[] | undefined;
      if (cua && new Set(cua).size < 2) return 'midpoint cần 2 điểm phân biệt';
    }
    if (['centroid','circumcenter','incenter'].includes(phep)) {
      const cua = params.cua as string[] | undefined;
      if (cua && new Set(cua).size < 3) return `${phep} cần ít nhất 3 điểm phân biệt`;
    }
    if (phep === 'intersect') {
      const d1 = JSON.stringify([params.doi1_loai, ...(params.doi1_data as string[]).sort()]);
      const d2 = JSON.stringify([params.doi2_loai, ...(params.doi2_data as string[]).sort()]);
      if (d1 === d2) return 'intersect cần 2 đối tượng khác nhau';
    }
    if (['reflect','project'].includes(phep)) {
      const diem = params.diem as string;
      const qd = params.qua_data;
      if (Array.isArray(qd) && (qd as string[]).includes(diem)) {
        return `Điểm nguồn '${diem}' không được nằm trong đối tượng phản chiếu/chiếu`;
      }
      if (typeof qd === 'string' && qd === diem) {
        return `Điểm nguồn '${diem}' không được trùng đối tượng`;
      }
    }
  }

  if (tool === 'extrude') {
    const existing = new Set(scene.vertices.map(v => (v as { id: string }).id));
    const newNames: string[] = [
      ...(params.ten_day as string[]),
      ...(params.dinh_ten ? [params.dinh_ten as string] : []),
      ...(params.dinh_ten_list ? (params.dinh_ten_list as string[]) : []),
    ];
    if (new Set(newNames).size !== newNames.length) return `Tên điểm trong extrude bị trùng: ${newNames}`;
    const overlap = newNames.filter(n => existing.has(n));
    if (overlap.length > 0) return `Tên điểm đã tồn tại: ${overlap.join(', ')}`;
  }

  // Rule 7: update tools cần đối tượng đã tồn tại
  if (tool === 'doi_mau_canh' || tool === 'doi_kieu_canh') {
    const canh = params.canh as string[];
    const edges = scene.edges as Array<{ from: string; to: string }>;
    const exists = edges.some(e =>
      (e.from === canh[0] && e.to === canh[1]) ||
      (e.from === canh[1] && e.to === canh[0])
    );
    if (!exists) return `Cạnh ${canh[0]}-${canh[1]} chưa tồn tại trong scene`;
  }

  if (tool === 'doi_mau_mat') {
    const mat = params.mat as string[];
    const faces = scene.faces as Array<{ vertices?: string[] }>;
    const exists = faces.some(f =>
      f.vertices && mat.every(v => f.vertices!.includes(v))
    );
    if (!exists) return `Mặt [${mat.join(',')}] chưa tồn tại trong scene`;
  }

  return null;
}
