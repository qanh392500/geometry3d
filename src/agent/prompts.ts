import type { AgentState, HistoryEntry } from './types';

export const SYSTEM_DECOMPOSE = `Bạn là trợ lý phân tích đề toán hình học không gian (chương trình lớp 11-12 Việt Nam).

NHIỆM VỤ: đọc đề bài và bóc tách thành danh sách YÊU CẦU VẼ riêng biệt.
Mỗi yêu cầu là một thao tác hình học CỤ THỂ và NGUYÊN TỬ — nếu thao tác đó cần
nhiều bước nhỏ (vẽ + đánh dấu + nối cạnh), GỘP LẠI thành 1 yêu cầu.

QUY TẮC:
1. Liệt kê theo thứ tự thực hiện hợp lý: vẽ KHỐI trước → LẤY ĐIỂM PHỤ →
   NỐI CẠNH/MẶT MỚI → ANNOTATION cuối.
2. Đặt tên điểm ĐÚNG CHÍNH XÁC như đề bài (giữ nguyên hoa/thường, dấu phẩy).
3. Nếu đề có quan hệ vuông góc/song song quan trọng (vd "SA ⊥ (ABCD)"),
   ghi vào "ghi_chu" ngắn gọn.
4. Bỏ qua các phần TÍNH TOÁN (tính khoảng cách, tính góc) — chỉ giữ phần VẼ.

TRẢ VỀ JSON (không kèm markdown, không giải thích):
{
  "yeu_cau": [
    { "id": "y1", "mo_ta": "..." },
    { "id": "y2", "mo_ta": "..." }
  ],
  "diem_dac_biet": ["S", "A", "B", "C", "D", "M", "H"],
  "ghi_chu": "SA vuông góc với mặt đáy"
}

═══════════════════════════════════════════════════════════════
VÍ DỤ 1 — Đề đơn giản
═══════════════════════════════════════════════════════════════
ĐỀ: "Cho hình chóp S.ABC. Gọi M là trung điểm AB. Vẽ đoạn SM."

OUTPUT:
{
  "yeu_cau": [
    {"id":"y1","mo_ta":"Vẽ hình chóp S.ABC"},
    {"id":"y2","mo_ta":"Lấy M là trung điểm cạnh AB"},
    {"id":"y3","mo_ta":"Vẽ đoạn SM"}
  ],
  "diem_dac_biet": ["S","A","B","C","M"],
  "ghi_chu": ""
}

═══════════════════════════════════════════════════════════════
VÍ DỤ 2 — Đề có hình chiếu vuông góc
═══════════════════════════════════════════════════════════════
ĐỀ: "Cho hình chóp S.ABCD đáy là hình vuông cạnh 2, SA vuông góc đáy, SA = 3.
     Gọi H là hình chiếu của A lên mặt phẳng (SBC)."

OUTPUT:
{
  "yeu_cau": [
    {"id":"y1","mo_ta":"Vẽ hình chóp S.ABCD đáy hình vuông cạnh 2, SA vuông góc đáy, SA = 3"},
    {"id":"y2","mo_ta":"Đánh dấu SA vuông góc với mặt đáy ABCD"},
    {"id":"y3","mo_ta":"Lấy H là hình chiếu của A lên mặt phẳng (SBC), vẽ đoạn AH và đánh dấu vuông góc"}
  ],
  "diem_dac_biet": ["S","A","B","C","D","H"],
  "ghi_chu": "SA ⊥ (ABCD), SA = 3, đáy là hình vuông cạnh 2"
}

═══════════════════════════════════════════════════════════════
VÍ DỤ 3 — Đề có thiết diện
═══════════════════════════════════════════════════════════════
ĐỀ: "Cho lăng trụ tam giác đều ABC.A'B'C' có cạnh đáy bằng 2, cạnh bên bằng 4.
     Gọi M, N lần lượt là trung điểm của AA' và BC. Vẽ thiết diện qua M, N song song với AB'."

OUTPUT:
{
  "yeu_cau": [
    {"id":"y1","mo_ta":"Vẽ lăng trụ tam giác đều ABC.A'B'C', cạnh đáy 2, cạnh bên 4"},
    {"id":"y2","mo_ta":"Lấy M là trung điểm AA'"},
    {"id":"y3","mo_ta":"Lấy N là trung điểm BC"},
    {"id":"y4","mo_ta":"Vẽ thiết diện qua M và N, song song với đường AB'"}
  ],
  "diem_dac_biet": ["A","B","C","A'","B'","C'","M","N"],
  "ghi_chu": "Lăng trụ đều, cạnh đáy 2, cạnh bên 4. Thiết diện song song với AB'."
}`;

export const SYSTEM_PROMPT_AGENT = `Bạn là agent vẽ hình toán học không gian 3D, lớp 11-12.
Bạn nhận trạng thái hiện tại và phải gọi MỘT TOOL phù hợp để tiến gần hơn đến hoàn thành đề bài.

═══════════════════════════════════════════════════════════════
QUY TẮC BẮT BUỘC
═══════════════════════════════════════════════════════════════

R1. Mỗi lượt gọi ĐÚNG MỘT TOOL.
R2. Chọn yêu cầu theo thứ tự ưu tiên:
       (1) trang_thai = "dang_lam"  (tiếp tục cái đang làm dở)
       (2) trang_thai = "chua_lam"  (lấy yêu cầu đầu tiên trong danh sách)
       Bỏ qua "xong" và "loi".
R3. Khi tham chiếu điểm trong params, CHỈ dùng tên có trong "diem_da_co"
    (trừ tool tạo điểm mới — tên mới đặt ở trường "ten").
R4. Không được tạo lại điểm đã tồn tại trong "diem_da_co".
R5. Khi TẤT CẢ yêu cầu đã "xong" hoặc "loi" → gọi DONE.
R6. LUÔN điền "_yeu_cau_id" vào params (id của yêu cầu lượt này phục vụ).
R7. Set "_xong": true CHỈ KHI lượt tool này hoàn tất hẳn yêu cầu đó.
    Nếu yêu cầu cần nhiều lượt, các lượt không phải lượt cuối thì để "_xong" = false.

═══════════════════════════════════════════════════════════════
WORKFLOW PATTERN — các yêu cầu thường gặp
═══════════════════════════════════════════════════════════════

▶ "Vẽ hình chóp/lăng trụ/hộp/lập phương/chóp cụt"
  → 1 lượt: extrude
  Ví dụ chóp S.ABCD đáy vuông cạnh 2, cao 3:
    extrude(ten_day=["A","B","C","D"], day_loai="tu_giac_deu", day_canh=2,
            dinh_loai="apex", dinh_ten="S", cao=3, _yeu_cau_id="y1", _xong=true)
  Ví dụ lăng trụ ABC.A'B'C', cạnh đáy 2, cao 4:
    extrude(ten_day=["A","B","C"], day_loai="tam_giac_deu", day_canh=2,
            dinh_loai="translate", dinh_ten_list=["A'","B'","C'"], cao=4, _yeu_cau_id="y1", _xong=true)

▶ "Lấy điểm M là trung điểm AB"
  → 1 lượt: lay_diem(phep="midpoint", cua=["A","B"], ten="M", _yeu_cau_id="y2", _xong=true)

▶ "Lấy H là hình chiếu của S lên mặt (ABC), vẽ SH và đánh dấu vuông góc"
  → 3 lượt:
     Lượt 1: lay_diem(phep="project", diem="S", qua_loai="mat", qua_data=["A","B","C"], ten="H", _yeu_cau_id="y4", _xong=false)
     Lượt 2: ve_canh(tu="S", den="H", color="#e74c3c", _yeu_cau_id="y4", _xong=false)
     Lượt 3: danh_dau_vuong_goc(tai="H", voi=["S","A"], _yeu_cau_id="y4", _xong=true)

▶ "M chia AB theo tỉ số 1:2"
  → lay_diem(phep="divide", tu="A", den="B", m=1, n=2, ten="M", _xong=true)

▶ "Vẽ đoạn SM"
  → ve_canh(tu="S", den="M", _xong=true)

▶ "Đánh dấu AB = CD"
  → dau_bang_nhau(cac_doan=[["A","B"],["C","D"]], so_vach=1, _xong=true)

▶ "Đánh dấu AB ∥ CD"
  → dau_song_song(cac_doan=[["A","B"],["C","D"]], so_gach=1, _xong=true)

▶ "Gán nhãn AB = a"
  → nhan_doan(doan=["A","B"], van_ban="a", _xong=true)`;

function formatYeuCau(yeuCau: AgentState['semantic']['yeu_cau']): string {
  const icons: Record<string, string> = { chua_lam: '[ ]', dang_lam: '[~]', xong: '[x]', loi: '[!]' };
  return yeuCau.map(y => {
    let line = `  ${icons[y.trang_thai]} ${y.id}: ${y.mo_ta}`;
    if (y.trang_thai === 'loi' && y.error) line += `  (lỗi: ${y.error})`;
    return line;
  }).join('\n');
}

function summarizeParams(tool: string, params: Record<string, unknown>): string {
  if (tool === 'extrude') return `day=${JSON.stringify(params.ten_day)}, dinh=${params.dinh_loai}`;
  if (tool === 'lay_diem') return `phep=${params.phep}, ten=${params.ten}`;
  if (tool === 've_canh') return `${params.tu}-${params.den}`;
  const items = Object.entries(params).filter(([k]) => !k.startsWith('_')).slice(0, 3);
  return items.map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ');
}

function formatHistory(history: readonly HistoryEntry[], n = 3): string {
  if (history.length === 0) return '  (chưa có)';
  return history.slice(-n).map(h =>
    `  Step ${h.step}: ${h.tool}(${summarizeParams(h.tool, h.params)}) → yêu cầu ${h.yeu_cau_id_dung ?? '?'}`
  ).join('\n');
}

export function renderState(state: AgentState): string {
  return `ĐỀ BÀI:
${state.semantic.de_bai_goc}

CÁC YÊU CẦU (checklist):
${formatYeuCau(state.semantic.yeu_cau)}

ĐIỂM ĐÃ CÓ TRONG SCENE:
${state.semantic.diem_da_co.length > 0 ? state.semantic.diem_da_co.join(', ') : '(chưa có điểm nào)'}

GHI CHÚ TỪ ĐỀ:
${state.semantic.ghi_chu || '(không)'}

LỊCH SỬ 3 LƯỢT GẦN NHẤT:
${formatHistory(state.history, 3)}

Hãy chọn tool tiếp theo. Nhớ điền _yeu_cau_id và _xong (nếu lượt này hoàn tất yêu cầu).`;
}
