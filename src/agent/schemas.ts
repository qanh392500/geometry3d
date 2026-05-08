// JSON schemas cho 18 tools. _yeu_cau_id và _xong inject tự động qua makeToolSpec.

export const EXTRUDE_SCHEMA = {
  type: 'object',
  required: ['ten_day', 'day_loai', 'dinh_loai', 'cao'],
  properties: {
    ten_day: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 12 },
    day_loai: { type: 'string', enum: ['tam_giac_deu', 'tu_giac_deu', 'chu_nhat', 'ngu_giac_deu', 'luc_giac_deu', 'tuy_y'] },
    day_canh:   { type: 'number', exclusiveMinimum: 0 },
    day_dai:    { type: 'number', exclusiveMinimum: 0 },
    day_rong:   { type: 'number', exclusiveMinimum: 0 },
    day_toa_do: { type: 'array', items: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 } },
    dinh_loai: { type: 'string', enum: ['apex', 'translate', 'scale_translate'] },
    dinh_ten:      { type: 'string' },
    dinh_ten_list: { type: 'array', items: { type: 'string' } },
    cao:   { type: 'number', exclusiveMinimum: 0 },
    ti_so: { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 1 },
  },
};

export const VE_HINH_TRU_SCHEMA = {
  type: 'object',
  required: ['ten_tam_day', 'ten_tam_tren', 'ban_kinh', 'cao'],
  properties: {
    ten_tam_day:  { type: 'string' },
    ten_tam_tren: { type: 'string' },
    ban_kinh:     { type: 'number', exclusiveMinimum: 0 },
    cao:          { type: 'number', exclusiveMinimum: 0 },
  },
};

export const VE_HINH_NON_SCHEMA = {
  type: 'object',
  required: ['ten_tam_day', 'ten_dinh', 'ban_kinh', 'cao'],
  properties: {
    ten_tam_day: { type: 'string' },
    ten_dinh:    { type: 'string' },
    ban_kinh:    { type: 'number', exclusiveMinimum: 0 },
    cao:         { type: 'number', exclusiveMinimum: 0 },
  },
};

export const VE_HINH_CAU_SCHEMA = {
  type: 'object',
  required: ['ten_tam', 'ban_kinh'],
  properties: {
    ten_tam:           { type: 'string' },
    ban_kinh:          { type: 'number', exclusiveMinimum: 0 },
    cac_diem_tren_cau: { type: 'array', items: { type: 'string' } },
  },
};

export const LAY_TOA_DO_SCHEMA = {
  type: 'object',
  required: ['ten', 'x', 'y', 'z'],
  properties: {
    ten:   { type: 'string' },
    x:     { type: 'number' },
    y:     { type: 'number' },
    z:     { type: 'number' },
    label: { type: 'string' },
  },
};

export const LAY_DIEM_SCHEMA = {
  type: 'object',
  required: ['ten', 'phep'],
  properties: {
    ten:  { type: 'string' },
    phep: { type: 'string', enum: ['midpoint', 'centroid', 'circumcenter', 'incenter', 'divide', 'reflect', 'project', 'intersect'] },
    cua:  { type: 'array', items: { type: 'string' } },
    tu:   { type: 'string' },
    den:  { type: 'string' },
    m:    { type: 'number', exclusiveMinimum: 0 },
    n:    { type: 'number', exclusiveMinimum: 0 },
    diem:     { type: 'string' },
    qua_loai: { type: 'string', enum: ['duong', 'mat', 'diem'] },
    qua_data: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' }, minItems: 2 }] },
    doi1_loai: { type: 'string', enum: ['duong', 'mat'] },
    doi1_data: { type: 'array', items: { type: 'string' }, minItems: 2 },
    doi2_loai: { type: 'string', enum: ['duong', 'mat'] },
    doi2_data: { type: 'array', items: { type: 'string' }, minItems: 2 },
  },
};

export const VE_DUONG_SCHEMA = {
  type: 'object',
  required: ['qua', 'loai'],
  properties: {
    qua:  { type: 'string' },
    loai: { type: 'string', enum: ['song_song', 'vuong_goc', 'phan_giac'] },
    voi_loai: { type: 'string', enum: ['duong', 'mat', 'vector'] },
    voi_data: { oneOf: [
      { type: 'array', items: { type: 'string' }, minItems: 2 },
      { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
    ]},
    goc_diem: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 },
  },
};

export const VE_MAT_SCHEMA = {
  type: 'object',
  required: ['loai'],
  properties: {
    loai: { type: 'string', enum: ['qua_3_diem', 'qua_song_song', 'qua_vuong_goc', 'thiet_dien'] },
    ba_diem:   { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 },
    chua_duong: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 },
    song_song_voi_loai: { type: 'string', enum: ['duong', 'mat'] },
    song_song_voi_data: { type: 'array', items: { type: 'string' }, minItems: 2 },
    chua_loai: { type: 'string', enum: ['diem', 'duong'] },
    chua_data: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 }] },
    vuong_goc_voi_loai: { type: 'string', enum: ['duong', 'mat'] },
    vuong_goc_voi_data: { type: 'array', items: { type: 'string' }, minItems: 2 },
    cat_qua_diem: { type: 'array', items: { type: 'string' }, minItems: 1 },
    cat_khoi: { type: 'string' },
    song_song_voi_loai2: { type: 'string', enum: ['duong', 'mat'] },
    song_song_voi_data2: { type: 'array', items: { type: 'string' }, minItems: 2 },
  },
};

export const VE_CANH_SCHEMA = {
  type: 'object',
  required: ['tu', 'den'],
  properties: {
    tu:     { type: 'string' },
    den:    { type: 'string' },
    color:  { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
    style:  { type: 'string', enum: ['solid', 'dashed', 'dotted'] },
    do_day: { type: 'number', exclusiveMinimum: 0 },
    label:  { type: 'string' },
  },
};

export const DANH_DAU_VUONG_GOC_SCHEMA = {
  type: 'object',
  required: ['tai', 'voi'],
  properties: {
    tai: { type: 'string' },
    voi: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 },
  },
};

export const NHAN_DOAN_SCHEMA = {
  type: 'object',
  required: ['doan', 'van_ban'],
  properties: {
    doan:    { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 },
    van_ban: { type: 'string' },
    vi_tri:  { type: 'string', enum: ['giua', 'dau', 'cuoi'] },
  },
};

export const NHAN_GOC_SCHEMA = {
  type: 'object',
  required: ['goc', 'van_ban'],
  properties: {
    goc:     { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 },
    van_ban: { type: 'string' },
  },
};

export const DAU_SONG_SONG_SCHEMA = {
  type: 'object',
  required: ['cac_doan', 'so_gach'],
  properties: {
    cac_doan: { type: 'array', items: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 }, minItems: 2 },
    so_gach:  { type: 'integer', minimum: 1, maximum: 3 },
  },
};

export const DAU_BANG_NHAU_SCHEMA = {
  type: 'object',
  required: ['cac_doan', 'so_vach'],
  properties: {
    cac_doan: { type: 'array', items: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 }, minItems: 2 },
    so_vach:  { type: 'integer', minimum: 1, maximum: 3 },
  },
};

export const DOI_MAU_CANH_SCHEMA = {
  type: 'object',
  required: ['canh', 'color'],
  properties: {
    canh:  { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 },
    color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
  },
};

export const DOI_MAU_MAT_SCHEMA = {
  type: 'object',
  required: ['mat', 'color'],
  properties: {
    mat:     { type: 'array', items: { type: 'string' }, minItems: 3 },
    color:   { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
    opacity: { type: 'number', minimum: 0, maximum: 1 },
  },
};

export const DOI_KIEU_CANH_SCHEMA = {
  type: 'object',
  required: ['canh'],
  properties: {
    canh:   { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 },
    style:  { type: 'string', enum: ['solid', 'dashed', 'dotted'] },
    do_day: { type: 'number', exclusiveMinimum: 0 },
  },
};

export const DONE_SCHEMA = {
  type: 'object',
  properties: {},
  additionalProperties: false,
};

// Inject _yeu_cau_id + _xong vào mọi schema
function makeToolSpec(name: string, description: string, schema: Record<string, unknown>) {
  const s = structuredClone(schema) as Record<string, unknown>;
  const props = (s.properties ?? {}) as Record<string, unknown>;
  props['_yeu_cau_id'] = { type: 'string', description: "ID của yêu cầu lượt này phục vụ. LUÔN ĐIỀN." };
  props['_xong'] = { type: 'boolean', description: 'true nếu lượt này hoàn tất hẳn yêu cầu.' };
  s.properties = props;
  return { type: 'function', function: { name, description, parameters: s } };
}

export const TOOLS_SPEC = [
  makeToolSpec('extrude',
    "Vẽ hình chóp/lăng trụ/hộp/lập phương/chóp cụt từ đáy đa giác. dinh_loai='apex' cho chóp, 'translate' cho lăng trụ/hộp, 'scale_translate' cho chóp cụt.",
    EXTRUDE_SCHEMA),
  makeToolSpec('ve_hinh_tru', 'Vẽ hình trụ với tâm đáy, tâm trên, bán kính, chiều cao.', VE_HINH_TRU_SCHEMA),
  makeToolSpec('ve_hinh_non', 'Vẽ hình nón với tâm đáy, đỉnh, bán kính đáy, chiều cao.', VE_HINH_NON_SCHEMA),
  makeToolSpec('ve_hinh_cau', 'Vẽ hình cầu với tâm và bán kính. Tùy chọn thêm điểm trên cầu.', VE_HINH_CAU_SCHEMA),
  makeToolSpec('lay_toa_do', 'Tạo điểm bằng tọa độ tường minh (x, y, z).', LAY_TOA_DO_SCHEMA),
  makeToolSpec('lay_diem',
    "Tạo điểm bằng phép tính: midpoint (trung điểm) | centroid (trọng tâm) | circumcenter (tâm ngoại tiếp) | incenter (tâm nội tiếp) | divide (chia đoạn) | reflect (đối xứng) | project (hình chiếu vuông góc) | intersect (giao điểm).",
    LAY_DIEM_SCHEMA),
  makeToolSpec('ve_duong', 'Vẽ đường thẳng qua điểm: song song, vuông góc, hoặc phân giác.', VE_DUONG_SCHEMA),
  makeToolSpec('ve_mat', 'Vẽ mặt phẳng: qua 3 điểm, song song, vuông góc, hoặc thiết diện.', VE_MAT_SCHEMA),
  makeToolSpec('ve_canh', 'Nối 2 điểm thành cạnh. Tùy chọn color, style, label.', VE_CANH_SCHEMA),
  makeToolSpec('danh_dau_vuong_goc', 'Đánh dấu góc vuông tại đỉnh giữa 2 cạnh.', DANH_DAU_VUONG_GOC_SCHEMA),
  makeToolSpec('nhan_doan', 'Gán nhãn chữ cho một đoạn thẳng.', NHAN_DOAN_SCHEMA),
  makeToolSpec('nhan_goc', 'Gán nhãn chữ cho góc xác định bởi 3 điểm [a, đỉnh, b].', NHAN_GOC_SCHEMA),
  makeToolSpec('dau_song_song', 'Đánh dấu cạnh song song (1-3 gạch).', DAU_SONG_SONG_SCHEMA),
  makeToolSpec('dau_bang_nhau', 'Đánh dấu cạnh bằng nhau (1-3 vạch).', DAU_BANG_NHAU_SCHEMA),
  makeToolSpec('doi_mau_canh', 'Đổi màu cạnh đã có trong scene.', DOI_MAU_CANH_SCHEMA),
  makeToolSpec('doi_mau_mat', 'Đổi màu/opacity mặt đã có trong scene.', DOI_MAU_MAT_SCHEMA),
  makeToolSpec('doi_kieu_canh', 'Đổi style/độ dày cạnh đã có.', DOI_KIEU_CANH_SCHEMA),
  makeToolSpec('DONE', 'Tất cả yêu cầu đã xong/lỗi. Kết thúc và render scene.', DONE_SCHEMA),
];

export const TOOL_SCHEMAS: Record<string, Record<string, unknown>> = Object.fromEntries(
  TOOLS_SPEC.map(t => [t.function.name, t.function.parameters as Record<string, unknown>])
);
