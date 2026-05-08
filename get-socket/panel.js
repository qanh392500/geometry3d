const frames = [];
let filtered = [];
let selectedIdx = null;
let paused = false;
let filterDir = 'all';
let filterText = '';

let stats = { total: 0, send: 0, recv: 0, size: 0 };

// Nhận frames từ background
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type !== 'wss_frame') return;
  if (paused) return;
  const frame = msg.frame;
  frame._idx = frames.length;
  frame._ts = new Date(frame.timestamp);
  frames.push(frame);
  updateStats(frame);
  applyFilter();
});

function updateStats(frame) {
  stats.total++;
  if (frame.direction === 'send') stats.send++;
  if (frame.direction === 'recv') stats.recv++;
  stats.size += frame.byteLength || 0;
  document.getElementById('stat-total').textContent = stats.total;
  document.getElementById('stat-send').textContent = stats.send;
  document.getElementById('stat-recv').textContent = stats.recv;
  document.getElementById('stat-size').textContent = formatSize(stats.size);
}

function formatSize(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
  return (b / 1048576).toFixed(1) + ' MB';
}

function formatTime(ts) {
  const d = new Date(ts);
  return d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0');
}

function getPreview(frame) {
  if (frame.type === 'open' || frame.type === 'open_ack') return '🔗 Connected: ' + frame.url;
  if (frame.type === 'close') return `🔌 Closed (${frame.code}) ${frame.reason || ''}`;
  if (frame.type === 'error') return '❌ Error';
  const d = frame.decoded;
  if (typeof d === 'string') return d.slice(0, 120);
  if (d && typeof d === 'object') return JSON.stringify(d).slice(0, 120);
  if (Array.isArray(frame.raw)) return '[binary] ' + frame.raw.slice(0, 20).join(' ');
  return String(frame.raw || '').slice(0, 120);
}

function applyFilter() {
  filtered = frames.filter(f => {
    if (filterDir !== 'all') {
      if (filterDir === 'send' && f.direction !== 'send') return false;
      if (filterDir === 'recv' && f.direction !== 'recv') return false;
    }
    if (filterText) {
      const hay = JSON.stringify(f).toLowerCase();
      if (!hay.includes(filterText.toLowerCase())) return false;
    }
    return true;
  });
  renderList();
}

function renderList() {
  const list = document.getElementById('frame-list');
  const wasAtBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;

  list.innerHTML = '';
  for (let i = 0; i < filtered.length; i++) {
    const f = filtered[i];
    const div = document.createElement('div');
    div.className = 'frame-item' + (selectedIdx === f._idx ? ' selected' : '');
    div.dataset.idx = f._idx;

    const dir = f.direction || f.type;
    const badgeClass = { send: 'send', recv: 'recv', open: 'open', open_ack: 'open', close: 'close', error: 'error' }[dir] || 'open';
    const badgeLabel = { send: 'SEND', recv: 'RECV', open: 'OPEN', open_ack: 'OPEN', close: 'CLOSE', error: 'ERR' }[dir] || dir.toUpperCase();

    div.innerHTML = `
      <div class="frame-header">
        <span class="badge ${badgeClass}">${badgeLabel}</span>
        <span class="frame-url" title="${f.url}">${f.url}</span>
        ${f.byteLength != null ? `<span class="frame-size">${formatSize(f.byteLength)}</span>` : ''}
        <span class="frame-time">${formatTime(f.timestamp)}</span>
      </div>
      <div class="frame-preview">${escHtml(getPreview(f))}</div>
    `;
    div.addEventListener('click', () => selectFrame(f._idx));
    list.appendChild(div);
  }

  if (wasAtBottom) list.scrollTop = list.scrollHeight;
}

function selectFrame(idx) {
  selectedIdx = idx;
  renderList();
  renderDetail();
}

// Detail tabs
let activeTab = 'decoded';
document.querySelectorAll('.tab').forEach(t => {
  t.addEventListener('click', () => {
    activeTab = t.dataset.tab;
    document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    renderDetail();
  });
});

function renderDetail() {
  const el = document.getElementById('detail-content');
  if (selectedIdx === null) { el.innerHTML = '<pre style="color:#8b949e">← Chọn một frame để xem chi tiết</pre>'; return; }
  const f = frames[selectedIdx];
  if (!f) return;

  if (activeTab === 'decoded') {
    el.innerHTML = '<pre>' + syntaxHighlight(f.decoded ?? f.raw) + '</pre>';
  } else if (activeTab === 'raw') {
    let rawStr = '';
    if (typeof f.raw === 'string') rawStr = f.raw;
    else if (Array.isArray(f.raw)) {
      const bytes = new Uint8Array(f.raw);
      // Hex dump
      rawStr = hexDump(bytes);
    } else rawStr = String(f.raw ?? '');
    el.innerHTML = '<pre style="color:#a5d6ff">' + escHtml(rawStr) + '</pre>';
  } else {
    // Info tab — toàn bộ metadata
    const info = { ...f };
    delete info.decoded;
    delete info.raw;
    el.innerHTML = '<pre>' + syntaxHighlight(info) + '</pre>';
  }
}

function hexDump(bytes) {
  const lines = [];
  for (let i = 0; i < bytes.length; i += 16) {
    const chunk = bytes.slice(i, i + 16);
    const hex = Array.from(chunk).map(b => b.toString(16).padStart(2, '0')).join(' ');
    const ascii = Array.from(chunk).map(b => b >= 32 && b < 127 ? String.fromCharCode(b) : '.').join('');
    lines.push(`${i.toString(16).padStart(6, '0')}  ${hex.padEnd(47)}  ${ascii}`);
  }
  return lines.join('\n');
}

function syntaxHighlight(obj) {
  if (obj === null || obj === undefined) return '<span class="null">null</span>';
  if (typeof obj === 'string') {
    // Thử parse nested JSON
    try {
      const parsed = JSON.parse(obj);
      return syntaxHighlight(parsed);
    } catch (_) {}
    return escHtml(obj);
  }
  const json = JSON.stringify(obj, null, 2);
  return escHtml(json)
    .replace(/"(\\u[0-9a-fA-F]{4}|\\[^u]|[^"\\])*"(\s*:)?/g, (match) => {
      if (/:$/.test(match)) return `<span class="key">${match}</span>`;
      return `<span class="str">${match}</span>`;
    })
    .replace(/\b(-?\d+\.?\d*([eE][+-]?\d+)?)\b/g, '<span class="num">$1</span>')
    .replace(/\btrue\b/g, '<span class="bool">true</span>')
    .replace(/\bfalse\b/g, '<span class="bool">false</span>')
    .replace(/\bnull\b/g, '<span class="null">null</span>');
}

function escHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Toolbar
document.getElementById('btn-pause').addEventListener('click', function () {
  paused = !paused;
  this.textContent = paused ? '▶ Resume' : '⏸ Pause';
});

document.getElementById('btn-clear').addEventListener('click', () => {
  frames.length = 0;
  filtered.length = 0;
  selectedIdx = null;
  stats = { total: 0, send: 0, recv: 0, size: 0 };
  document.getElementById('stat-total').textContent = 0;
  document.getElementById('stat-send').textContent = 0;
  document.getElementById('stat-recv').textContent = 0;
  document.getElementById('stat-size').textContent = '0 B';
  renderList();
  renderDetail();
});

document.getElementById('btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(frames, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `wss-capture-${Date.now()}.json`;
  a.click();
});

// Filter pills
document.querySelectorAll('.pill').forEach(p => {
  p.addEventListener('click', () => {
    document.querySelectorAll('.pill').forEach(x => x.classList.remove('active'));
    p.classList.add('active');
    filterDir = p.dataset.filter;
    applyFilter();
  });
});

document.getElementById('filter-text').addEventListener('input', (e) => {
  filterText = e.target.value;
  applyFilter();
});
