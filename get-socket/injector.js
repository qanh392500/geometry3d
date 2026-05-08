// Chạy trong MAIN world — hook trực tiếp vào WebSocket của trang
(function () {
  if (window.__wssInspectorInjected) return;
  window.__wssInspectorInjected = true;

  const OriginalWebSocket = window.WebSocket;

  function dispatch(frame) {
    window.dispatchEvent(new CustomEvent('__wss_frame__', { detail: frame }));
  }

  window.WebSocket = function (url, protocols) {
    const ws = protocols ? new OriginalWebSocket(url, protocols) : new OriginalWebSocket(url);
    const id = Math.random().toString(36).slice(2);
    const connectedAt = Date.now();

    dispatch({
      type: 'open',
      id,
      url,
      protocols: ws.protocol || null,
      timestamp: connectedAt,
      readyState: ws.readyState,
    });

    ws.addEventListener('open', () => {
      dispatch({
        type: 'open_ack',
        id,
        url,
        protocol: ws.protocol,
        timestamp: Date.now(),
        extensions: ws.extensions,
        binaryType: ws.binaryType,
      });
    });

    ws.addEventListener('message', (event) => {
      const raw = event.data;
      let decoded = null;
      let encoding = 'text';
      let byteLength = null;

      if (typeof raw === 'string') {
        encoding = 'text';
        byteLength = new Blob([raw]).size;
        try { decoded = JSON.parse(raw); } catch (_) { decoded = raw; }
      } else if (raw instanceof ArrayBuffer) {
        encoding = 'arraybuffer';
        byteLength = raw.byteLength;
        const bytes = new Uint8Array(raw);
        const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        try { decoded = JSON.parse(text); } catch (_) { decoded = text; }
      } else if (raw instanceof Blob) {
        encoding = 'blob';
        byteLength = raw.size;
        raw.arrayBuffer().then(buf => {
          const bytes = new Uint8Array(buf);
          const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
          let dec;
          try { dec = JSON.parse(text); } catch (_) { dec = text; }
          dispatch({
            type: 'message',
            direction: 'recv',
            id,
            url,
            timestamp: Date.now(),
            encoding: 'blob',
            byteLength,
            raw: Array.from(bytes),
            decoded: dec,
          });
        });
        return;
      }

      dispatch({
        type: 'message',
        direction: 'recv',
        id,
        url,
        timestamp: Date.now(),
        encoding,
        byteLength,
        raw: typeof raw === 'string' ? raw : Array.from(new Uint8Array(raw)),
        decoded,
      });
    });

    ws.addEventListener('close', (event) => {
      dispatch({
        type: 'close',
        id,
        url,
        timestamp: Date.now(),
        code: event.code,
        reason: event.reason,
        wasClean: event.wasClean,
        duration: Date.now() - connectedAt,
      });
    });

    ws.addEventListener('error', () => {
      dispatch({
        type: 'error',
        id,
        url,
        timestamp: Date.now(),
      });
    });

    // Hook send
    const originalSend = ws.send.bind(ws);
    ws.send = function (data) {
      let encoding = 'text';
      let byteLength = null;
      let raw = data;
      let decoded = null;

      if (typeof data === 'string') {
        encoding = 'text';
        byteLength = new Blob([data]).size;
        try { decoded = JSON.parse(data); } catch (_) { decoded = data; }
      } else if (data instanceof ArrayBuffer) {
        encoding = 'arraybuffer';
        byteLength = data.byteLength;
        const bytes = new Uint8Array(data);
        const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        raw = Array.from(bytes);
        try { decoded = JSON.parse(text); } catch (_) { decoded = text; }
      } else if (data instanceof Blob) {
        encoding = 'blob';
        byteLength = data.size;
        data.arrayBuffer().then(buf => {
          const bytes = new Uint8Array(buf);
          const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
          let dec;
          try { dec = JSON.parse(text); } catch (_) { dec = text; }
          dispatch({
            type: 'message',
            direction: 'send',
            id,
            url,
            timestamp: Date.now(),
            encoding: 'blob',
            byteLength,
            raw: Array.from(bytes),
            decoded: dec,
          });
        });
        return originalSend(data);
      }

      dispatch({
        type: 'message',
        direction: 'send',
        id,
        url,
        timestamp: Date.now(),
        encoding,
        byteLength,
        raw,
        decoded,
      });

      return originalSend(data);
    };

    return ws;
  };

  // Copy prototype
  window.WebSocket.prototype = OriginalWebSocket.prototype;
  Object.defineProperty(window.WebSocket, 'CONNECTING', { value: 0 });
  Object.defineProperty(window.WebSocket, 'OPEN', { value: 1 });
  Object.defineProperty(window.WebSocket, 'CLOSING', { value: 2 });
  Object.defineProperty(window.WebSocket, 'CLOSED', { value: 3 });
})();
