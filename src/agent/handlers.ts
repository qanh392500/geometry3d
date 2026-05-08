import type { Delta, ToolHandler } from './types';

type P = Record<string, unknown>;

function emptyDelta(): Delta {
  return { vertices: [], edges: [], faces: [], annotations: [] };
}

// ─── Geometry helpers ────────────────────────────────────────────────────────

function computeBaseCoords(day_loai: string, p: P): [number, number, number][] {
  switch (day_loai) {
    case 'tam_giac_deu': {
      const a = p.day_canh as number;
      const R = a / Math.sqrt(3);
      return [[0, 0, R], [-a / 2, 0, -R / 2], [a / 2, 0, -R / 2]];
    }
    case 'tu_giac_deu': {
      const a = (p.day_canh as number) / 2;
      return [[-a, 0, -a], [a, 0, -a], [a, 0, a], [-a, 0, a]];
    }
    case 'chu_nhat': {
      const d = p.day_dai as number, r = p.day_rong as number;
      return [[0, 0, 0], [d, 0, 0], [d, 0, r], [0, 0, r]];
    }
    case 'ngu_giac_deu':
    case 'luc_giac_deu': {
      const n = day_loai === 'ngu_giac_deu' ? 5 : 6;
      const a = p.day_canh as number;
      const R = a / (2 * Math.sin(Math.PI / n));
      return Array.from({ length: n }, (_, i) => {
        const theta = (2 * Math.PI * i) / n - Math.PI / 2;
        return [R * Math.cos(theta), 0, R * Math.sin(theta)] as [number, number, number];
      });
    }
    case 'tuy_y':
      return p.day_toa_do as [number, number, number][];
    default:
      throw new Error(`day_loai không hỗ trợ: ${day_loai}`);
  }
}

function buildExtrudeDelta(p: P): Delta {
  const tenDay = p.ten_day as string[];
  const coords = computeBaseCoords(p.day_loai as string, p);
  const cao = p.cao as number;

  const baseVertices = tenDay.map((id, i) => ({
    id, x: coords[i][0], y: 0, z: coords[i][2],
  }));

  const topVertices: Record<string, unknown>[] = [];
  const dinhLoai = p.dinh_loai as string;

  if (dinhLoai === 'apex') {
    topVertices.push({
      id: p.dinh_ten as string,
      compute: 'apex_regular',
      base: tenDay,
      height: cao,
    });
  } else if (dinhLoai === 'translate') {
    const names = p.dinh_ten_list as string[];
    names.forEach((id, i) => {
      topVertices.push({ id, compute: 'translate', from: tenDay[i], vector: [0, cao, 0] });
    });
  } else if (dinhLoai === 'scale_translate') {
    const names = p.dinh_ten_list as string[];
    const ti_so = p.ti_so as number;
    // Thêm tâm đáy làm vertex nội bộ
    topVertices.push({ id: '_O_base_tmp', compute: 'centroid', of: tenDay, show_label: false });
    names.forEach((id, i) => {
      topVertices.push({
        id,
        compute: 'scale_from',
        point: tenDay[i],
        center: '_O_base_tmp',
        k: ti_so,
      });
    });
    // Dịch top vertices lên theo cao — dùng translate sau scale
    // Overwrite lại: scale_from cho tọa độ XZ, translate cho Y
    // Thực tế: scale giữ y=0 vì base ở y=0 và center ở y=0, nên sau đó translate y = cao
    for (const tv of topVertices) {
      if (tv.id !== '_O_base_tmp') {
        const orig = tv as Record<string, unknown>;
        const tmpId = `_scaled_${orig.id as string}`;
        orig.id = tmpId;
        topVertices.push({
          id: (orig as { id: string }).id.replace('_scaled_', ''),
          compute: 'translate',
          from: tmpId,
          vector: [0, cao, 0],
        });
      }
    }
  }

  const edges = buildExtrudeEdges(tenDay, dinhLoai, p);
  const faces = buildExtrudeFaces(tenDay, dinhLoai, p);

  return {
    vertices: [...baseVertices, ...topVertices],
    edges,
    faces,
    annotations: [],
  };
}

function buildExtrudeEdges(base: string[], dinhLoai: string, p: P): Record<string, unknown>[] {
  const edges: Record<string, unknown>[] = [];
  const n = base.length;
  // Cạnh đáy
  for (let i = 0; i < n; i++) {
    edges.push({ from: base[i], to: base[(i + 1) % n] });
  }
  if (dinhLoai === 'apex') {
    const apex = p.dinh_ten as string;
    for (const b of base) edges.push({ from: apex, to: b });
  } else {
    const top = p.dinh_ten_list as string[];
    // Cạnh bên
    for (let i = 0; i < n; i++) edges.push({ from: base[i], to: top[i] });
    // Cạnh đỉnh
    for (let i = 0; i < top.length; i++) edges.push({ from: top[i], to: top[(i + 1) % top.length] });
  }
  return edges;
}

function buildExtrudeFaces(base: string[], dinhLoai: string, p: P): Record<string, unknown>[] {
  const faces: Record<string, unknown>[] = [];
  const n = base.length;
  faces.push({ vertices: [...base], opacity: 0.1 }); // đáy
  if (dinhLoai === 'apex') {
    const apex = p.dinh_ten as string;
    for (let i = 0; i < n; i++) {
      faces.push({ vertices: [apex, base[i], base[(i + 1) % n]], opacity: 0.08 });
    }
  } else {
    const top = p.dinh_ten_list as string[];
    faces.push({ vertices: [...top], opacity: 0.1 }); // đỉnh
    for (let i = 0; i < n; i++) {
      faces.push({ vertices: [base[i], base[(i + 1) % n], top[(i + 1) % n], top[i]], opacity: 0.08 });
    }
  }
  return faces;
}

function mapPhepToCompute(phep: string, p: P): Record<string, unknown> {
  switch (phep) {
    case 'midpoint': return { compute: 'midpoint', of: p.cua };
    case 'centroid': return { compute: 'centroid', of: p.cua };
    case 'circumcenter': return { compute: 'circumcenter', of: p.cua };
    case 'incenter': return { compute: 'incenter', of: p.cua };
    case 'divide': return { compute: 'divide_segment', from: p.tu, to: p.den, m: p.m, n: p.n };
    case 'reflect':
      return p.qua_loai === 'duong'
        ? { compute: 'reflect_over_line', point: p.diem, line: p.qua_data }
        : { compute: 'reflect_over_plane', point: p.diem, plane: p.qua_data };
    case 'project':
      return p.qua_loai === 'duong'
        ? { compute: 'foot_to_line', from: p.diem, line: p.qua_data }
        : { compute: 'foot_to_plane', from: p.diem, plane: p.qua_data };
    case 'intersect':
      if (p.doi1_loai === 'duong' && p.doi2_loai === 'mat') {
        return { compute: 'intersect_line_plane', line: p.doi1_data, plane: p.doi2_data };
      }
      if (p.doi1_loai === 'mat' && p.doi2_loai === 'duong') {
        return { compute: 'intersect_line_plane', line: p.doi2_data, plane: p.doi1_data };
      }
      return { compute: 'intersect_line_line', line1: p.doi1_data, line2: p.doi2_data };
    default:
      throw new Error(`phep không hỗ trợ: ${phep}`);
  }
}

// ─── Tool Handlers ───────────────────────────────────────────────────────────

export const TOOL_HANDLERS: Record<string, ToolHandler> = {
  extrude: (p) => buildExtrudeDelta(p),

  ve_hinh_tru: (p) => {
    // Xấp xỉ hình trụ bằng lăng trụ 12 cạnh cho renderer Three.js
    const n = 12;
    const r = p.ban_kinh as number;
    const cao = p.cao as number;
    const tamDay = p.ten_tam_day as string;
    const tamTren = p.ten_tam_tren as string;
    const baseNames = Array.from({ length: n }, (_, i) => `${tamDay}_${i}`);
    const topNames = Array.from({ length: n }, (_, i) => `${tamTren}_${i}`);
    const vertices: Record<string, unknown>[] = [
      { id: tamDay, x: 0, y: 0, z: 0, show_label: false },
      { id: tamTren, compute: 'translate', from: tamDay, vector: [0, cao, 0] },
    ];
    baseNames.forEach((id, i) => {
      const a = (2 * Math.PI * i) / n;
      vertices.push({ id, x: r * Math.cos(a), y: 0, z: r * Math.sin(a), show_label: false });
    });
    topNames.forEach((id, i) => {
      vertices.push({ id, compute: 'translate', from: baseNames[i], vector: [0, cao, 0], show_label: false });
    });
    const edges: Record<string, unknown>[] = [];
    for (let i = 0; i < n; i++) {
      edges.push({ from: baseNames[i], to: baseNames[(i + 1) % n] });
      edges.push({ from: topNames[i], to: topNames[(i + 1) % n] });
      if (i % 3 === 0) edges.push({ from: baseNames[i], to: topNames[i] });
    }
    const faces: Record<string, unknown>[] = [
      { vertices: [...baseNames], opacity: 0.1 },
      { vertices: [...topNames], opacity: 0.1 },
    ];
    for (let i = 0; i < n; i++) {
      faces.push({ vertices: [baseNames[i], baseNames[(i + 1) % n], topNames[(i + 1) % n], topNames[i]], opacity: 0.08 });
    }
    return { vertices, edges, faces, annotations: [] };
  },

  ve_hinh_non: (p) => {
    const n = 12;
    const r = p.ban_kinh as number;
    const cao = p.cao as number;
    const tamDay = p.ten_tam_day as string;
    const dinh = p.ten_dinh as string;
    const baseNames = Array.from({ length: n }, (_, i) => `${tamDay}_${i}`);
    const vertices: Record<string, unknown>[] = [
      { id: tamDay, x: 0, y: 0, z: 0, show_label: false },
      { id: dinh, x: 0, y: cao, z: 0 },
    ];
    baseNames.forEach((id, i) => {
      const a = (2 * Math.PI * i) / n;
      vertices.push({ id, x: r * Math.cos(a), y: 0, z: r * Math.sin(a), show_label: false });
    });
    const edges: Record<string, unknown>[] = [];
    for (let i = 0; i < n; i++) {
      edges.push({ from: baseNames[i], to: baseNames[(i + 1) % n] });
      if (i % 3 === 0) edges.push({ from: dinh, to: baseNames[i] });
    }
    const faces: Record<string, unknown>[] = [
      { vertices: [...baseNames], opacity: 0.1 },
      ...Array.from({ length: n }, (_, i) => ({
        vertices: [dinh, baseNames[i], baseNames[(i + 1) % n]], opacity: 0.08,
      })),
    ];
    return { vertices, edges, faces, annotations: [] };
  },

  ve_hinh_cau: (p) => {
    // Render cầu bằng wireframe đơn giản — Three.js renderer sẽ cần handle riêng
    const tam = p.ten_tam as string;
    const r = p.ban_kinh as number;
    const diem = (p.cac_diem_tren_cau as string[] | undefined) ?? [];
    const vertices: Record<string, unknown>[] = [{ id: tam, x: 0, y: r, z: 0 }];
    diem.forEach(id => vertices.push({ id, x: r, y: r, z: 0, show_label: true }));
    return { vertices, edges: [], faces: [], annotations: [] };
  },

  lay_toa_do: (p) => ({
    vertices: [{ id: p.ten, x: p.x, y: p.y, z: p.z, label: p.label }],
    edges: [], faces: [], annotations: [],
  }),

  lay_diem: (p) => ({
    vertices: [{ id: p.ten, ...mapPhepToCompute(p.phep as string, p), label: p.ten as string }],
    edges: [], faces: [], annotations: [],
  }),

  ve_canh: (p) => ({
    vertices: [],
    edges: [{ from: p.tu, to: p.den, color: p.color, style: p.style, width: p.do_day, label: p.label }],
    faces: [], annotations: [],
  }),

  ve_duong: (_p) => emptyDelta(), // decorative — không tạo geometry mới

  ve_mat: (p) => {
    const loai = p.loai as string;
    if (loai === 'qua_3_diem') {
      return {
        vertices: [],
        edges: [],
        faces: [{ vertices: p.ba_diem as string[], color: '#3498db', opacity: 0.3 }],
        annotations: [],
      };
    }
    if (loai === 'thiet_dien') {
      // Declare ý định — resolver sẽ expand (feature phức tạp, trả về face với compute)
      return {
        vertices: [],
        edges: [],
        faces: [{
          compute: 'section_through_points',
          through: p.cat_qua_diem,
          of_solid: p.cat_khoi ?? null,
          color: '#ffd700',
          opacity: 0.4,
        }],
        annotations: [],
      };
    }
    // qua_song_song, qua_vuong_goc: declare intent cho resolver
    return {
      vertices: [],
      edges: [],
      faces: [{ compute: `plane_${loai}`, ...p, color: '#3498db', opacity: 0.3 }],
      annotations: [],
    };
  },

  danh_dau_vuong_goc: (p) => ({
    vertices: [],
    edges: [],
    faces: [],
    annotations: [{ type: 'right_angle_mark', a: (p.voi as string[])[0], vertex: p.tai, b: (p.voi as string[])[1] }],
  }),

  nhan_doan: (p) => ({
    vertices: [],
    edges: [],
    faces: [],
    annotations: [{ type: 'distance_label', from: (p.doan as string[])[0], to: (p.doan as string[])[1], label: p.van_ban }],
  }),

  nhan_goc: (p) => ({
    vertices: [],
    edges: [],
    faces: [],
    annotations: [{ type: 'angle_mark', a: (p.goc as string[])[0], vertex: (p.goc as string[])[1], b: (p.goc as string[])[2], label: p.van_ban }],
  }),

  dau_song_song: (p) => ({
    vertices: [],
    edges: [],
    faces: [],
    annotations: (p.cac_doan as string[][]).map(seg => ({
      type: 'parallel_mark', edge: seg, rank: p.so_gach,
    })),
  }),

  dau_bang_nhau: (p) => ({
    vertices: [],
    edges: [],
    faces: [],
    annotations: (p.cac_doan as string[][]).map(seg => ({
      type: 'tick_mark', edge: seg, count: p.so_vach,
    })),
  }),

  doi_mau_canh: (_p) => emptyDelta(), // update in-place — handled by validateAndApply post-merge

  doi_mau_mat: (_p) => emptyDelta(),

  doi_kieu_canh: (_p) => emptyDelta(),

  DONE: () => emptyDelta(),
};
