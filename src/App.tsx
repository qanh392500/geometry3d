import { useState, useCallback } from 'react';
import ThreeCanvas from './ThreeCanvas';
import { callAI, buildInput } from './ai/index';
import { runAgent } from './agent/loop';
import type { AgentProgress } from './agent/loop';
import { EXAMPLES } from './examples';
import type { Scene } from './types';
import './App.css';

const LS_KEY = 'geometry3d_apikey';

export default function App() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(LS_KEY) ?? '');
  const [description, setDescription] = useState('');
  const [scene, setScene] = useState<Scene | null>(null);
  const [jsonDebug, setJsonDebug] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [charCount, setCharCount] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [agentMode, setAgentMode] = useState(false);
  const [agentLog, setAgentLog] = useState<AgentProgress[]>([]);

  const saveKey = (k: string) => {
    setApiKey(k);
    localStorage.setItem(LS_KEY, k);
  };

  const handleNewShape = useCallback(() => {
    setScene(null);
    setIsEditing(false);
    setDescription('');
    setJsonDebug('');
    setError('');
    setCharCount(null);
    setAgentLog([]);
  }, []);

  const handleCopyPrompt = useCallback(async () => {
    const fullPrompt = buildInput(description.trim() || '[chưa nhập mô tả bài toán]');
    try {
      await navigator.clipboard.writeText(fullPrompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Không thể copy vào clipboard');
    }
  }, [description]);

  const handleRender = useCallback(async () => {
    if (!apiKey.trim()) { setError('Vui lòng nhập DeepInfra API key'); return; }
    if (!description.trim()) { setError('Vui lòng mô tả bài toán'); return; }
    setError('');
    setLoading(true);
    setCharCount(0);
    setJsonDebug('');

    if (agentMode) {
      setAgentLog([]);
      try {
        const { scene: s } = await runAgent(
          apiKey.trim(),
          description.trim(),
          (p) => {
            setAgentLog(prev => [...prev, p]);
            if (p.sceneSnapshot) setScene(p.sceneSnapshot);
          },
        );
        setScene(s);
        setIsEditing(false);
        setDescription('');
        setJsonDebug(JSON.stringify(s, null, 2));
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const s = await callAI(
        apiKey.trim(),
        description.trim(),
        (count) => setCharCount(count),
        isEditing ? scene : null,
      );
      setScene(s);
      setIsEditing(true);
      setDescription('');
      setJsonDebug(JSON.stringify(s, null, 2));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [apiKey, description, isEditing, scene, agentMode]);

  const loadExample = (ex: typeof EXAMPLES[0]) => {
    setScene(ex.scene);
    setIsEditing(true);
    setJsonDebug(JSON.stringify(ex.scene, null, 2));
    setError('');
    setCharCount(null);
    setDescription('');
  };

  const placeholder = isEditing
    ? 'Ví dụ: Thêm đường cao SH, đổi màu mặt đáy thành xanh, tăng chiều cao lên 4...'
    : 'Ví dụ: Hình chóp tứ giác đều S.ABCD có cạnh đáy bằng 2, chiều cao bằng 3. Vẽ đường cao SH và gọi O là tâm đáy.';

  const btnLabel = loading
    ? (agentMode ? 'Agent đang vẽ...' : 'Đang xử lý...')
    : agentMode ? 'Vẽ với Agent'
    : isEditing ? 'Chỉnh sửa hình' : 'Render với AI';

  return (
    <div className="app">
      <div className="left-panel">
        <div className="panel-header">
          <h1>Hình Học Không Gian 3D</h1>
          <p className="subtitle">Lớp 12 — DeepSeek V3.2 · {agentMode ? 'Agent Loop' : 'Vẽ thẳng'}</p>
        </div>

        <section className="section">
          <label className="label">DeepInfra API Key</label>
          <input
            type="password"
            className="input"
            value={apiKey}
            onChange={e => saveKey(e.target.value)}
            placeholder="Nhập DeepInfra API key..."
          />
          {apiKey && (
            <span className="key-saved">Key đã lưu trong trình duyệt</span>
          )}
        </section>

        <section className="section">
          <div className="label-row">
            <label className="label">Chế độ AI</label>
          </div>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            <button
              className={`btn ${!agentMode ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: 1, fontSize: '13px' }}
              onClick={() => setAgentMode(false)}
            >
              Vẽ thẳng (1 lượt)
            </button>
            <button
              className={`btn ${agentMode ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: 1, fontSize: '13px' }}
              onClick={() => { setAgentMode(true); setIsEditing(false); }}
            >
              Agent Loop (DeepSeek)
            </button>
          </div>
          {agentMode && (
            <div style={{ fontSize: '12px', color: '#e67e22', background: '#fef9f0', border: '1px solid #f0c060', borderRadius: '6px', padding: '8px 10px', lineHeight: '1.5' }}>
              ⚠️ <strong>Đang thử nghiệm</strong> — Agent Loop có thể chưa ổn định. Nếu gặp lỗi, thử lại hoặc dùng chế độ Vẽ thẳng.
            </div>
          )}
        </section>

        <section className="section">
          <div className="label-row">
            <label className="label">
              {agentMode ? 'Đề bài (Agent sẽ tự phân tích)' : isEditing ? 'Yêu cầu chỉnh sửa' : 'Mô tả bài toán'}
            </label>
            {isEditing && !agentMode && (
              <span className="edit-badge">Đang chỉnh hình</span>
            )}
          </div>
          <textarea
            className="textarea"
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder={placeholder}
            rows={6}
          />
        </section>

        <div className="btn-row">
          <button
            className={`btn ${agentMode ? 'btn-primary' : isEditing ? 'btn-edit' : 'btn-primary'}`}
            onClick={handleRender}
            disabled={loading}
          >
            {btnLabel}
          </button>
          {(isEditing || agentMode) && (
            <button
              className="btn btn-new"
              onClick={handleNewShape}
              disabled={loading}
              title="Xóa hình hiện tại, bắt đầu hình mới"
            >
              + Hình mới
            </button>
          )}
          {!isEditing && !agentMode && (
            <button
              className="btn btn-secondary"
              onClick={handleCopyPrompt}
              title="Copy toàn bộ prompt sẽ gửi lên API"
            >
              {copied ? '✓ Đã copy' : '📋 Copy prompt'}
            </button>
          )}
        </div>

        {loading && (
          <div className="stream-counter">
            <span className="stream-dot" />
            {agentMode
              ? <>Agent đang vẽ... step <strong>{agentLog.length}</strong></>
              : <>Đang nhận... <strong>{(charCount ?? 0).toLocaleString()}</strong> tokens</>
            }
          </div>
        )}

        {!loading && (agentMode ? agentLog.length > 0 : charCount !== null && charCount > 0) && (
          <div className="stream-done">
            {agentMode
              ? <>Hoàn tất — <strong>{agentLog.filter(p => p.ok).length}</strong> bước thành công</>
              : <>Hoàn tất — <strong>{(charCount ?? 0).toLocaleString()}</strong> tokens</>
            }
          </div>
        )}

        {error && <div className="error">{error}</div>}

        <section className="section">
          <label className="label">Ví dụ mẫu (test renderer)</label>
          <div className="examples-grid">
            {EXAMPLES.map((ex, i) => (
              <button key={i} className="btn btn-example" onClick={() => loadExample(ex)}>
                {i + 1}. {ex.name}
              </button>
            ))}
          </div>
        </section>

        {agentLog.length > 0 && (
          <section className="section">
            <label className="label">Agent Log</label>
            <div className="json-debug" style={{ maxHeight: '200px', overflowY: 'auto', fontSize: '11px' }}>
              {agentLog.map((p, i) => (
                <div key={i} style={{ color: p.ok ? '#2ecc71' : '#e74c3c', marginBottom: '2px' }}>
                  {p.ok ? '✓' : '✗'} Step {p.step}: {p.tool}
                  {p.yeuCauId ? ` [${p.yeuCauId}]` : ''}
                  {p.error ? ` — ${p.error}` : ''}
                </div>
              ))}
            </div>
          </section>
        )}

        {jsonDebug && (
          <section className="section">
            <label className="label">JSON Debug</label>
            <pre className="json-debug">{jsonDebug}</pre>
          </section>
        )}
      </div>

      <div className="right-panel">
        <ThreeCanvas scene={scene} />
        {!scene && (
          <div className="canvas-placeholder">
            <div className="placeholder-content">
              <div className="placeholder-icon">📐</div>
              <p>Nhập mô tả bài toán và nhấn Render,</p>
              <p>hoặc chọn một ví dụ mẫu bên trái.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
