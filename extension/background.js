// Opens the BreakBox Side Panel directly when clicking the toolbar icon
chrome.runtime.onInstalled.addListener(async () => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    try {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    } catch (err) {
      console.warn("Could not set sidePanel behavior:", err);
    }
  }
});

// Allows side panel to trigger a native browser notification for the 10:50 AM confirm pop-up demo
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "SHOW_BREAKBOX_NOTIFICATION") {
    chrome.notifications.create({
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: msg.title || "Swiggy BreakBox · 10:50 AM Confirm",
      message: msg.message || "Confirm, edit, or cancel before the restaurant starts cooking."
    });
    sendResponse({ ok: true });
    return true;
  }
  return false;
});
