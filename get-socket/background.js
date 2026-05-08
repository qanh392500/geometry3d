// Mở side panel khi click icon
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ tabId: tab.id });
});

// Relay frames từ content script → panel
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type === 'wss_frame') {
    // Gửi tới tất cả panel đang mở
    chrome.runtime.sendMessage({ type: 'wss_frame', frame: msg.frame, tabId: sender.tab?.id }).catch(() => {});
  }
});
