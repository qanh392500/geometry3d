// Chạy trong ISOLATED world — nhận event từ injector.js và relay lên background
window.addEventListener('__wss_frame__', (e) => {
  chrome.runtime.sendMessage({ type: 'wss_frame', frame: e.detail }).catch(() => {});
});
