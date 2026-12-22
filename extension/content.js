// Read-only helper that inspects visible restaurant/menu text on the active swiggy.com tab.
// Never modifies Swiggy's DOM, never touches auth tokens, cookies, OTPs, or payment fields.

const PROMO_PATTERNS = /cashback|flat|off|discount|coupon|code|free delivery|use code|offer|save|upto|up to|extra|bonus|reward|scratch/i;
const FILLER_PATTERNS = /\bADD\b|\bCUSTOMISABLE\b|\bBESTSELLER\b|\bPURE VEG\b|\bNEW\b/i;

function extractVisibleContext() {
  const url = window.location.href;
  const title = document.title;
  const isSwiggy = /(^|\.)swiggy\.com$/i.test(window.location.hostname);

  const headingEl = document.querySelector("h1");
  const restaurantName = headingEl ? headingEl.textContent.trim().slice(0, 80) : "";

  // Best-effort lightweight extraction of visible menu items containing ₹ prices
  const dishCandidates = [];
  const seen = new Set();
  const candidates = document.querySelectorAll("div, section, li");
  for (const el of candidates) {
    if (dishCandidates.length >= 12) break;
    if (el.children.length > 8) continue;
    const text = (el.innerText || "").replace(/\s+/g, " ").trim();
    if (text.length < 8 || text.length > 140) continue;

    // Skip promotional / offer elements
    if (PROMO_PATTERNS.test(text)) continue;

    const priceMatch = text.match(/₹\s?(\d{2,4})/);
    if (!priceMatch) continue;
    const price = Number(priceMatch[1]);
    if (price < 40 || price > 1200) continue;

    // Name is whatever comes before the ₹ sign, stripped of filler words
    const nameGuess = text
      .split(/₹|\bADD\b|\bCUSTOMISABLE\b/i)[0]
      .replace(FILLER_PATTERNS, "")
      .trim()
      .slice(0, 64);
    if (nameGuess.length < 4) continue;

    // Skip if the name itself looks like a promo
    if (PROMO_PATTERNS.test(nameGuess)) continue;

    const key = `${nameGuess.toLowerCase()}-${price}`;
    if (seen.has(key)) continue;
    seen.add(key);
    dishCandidates.push({
      name: nameGuess,
      price,
      source: "swiggy-tab"
    });
  }

  return {
    isSwiggy,
    url,
    title,
    restaurantName,
    dishCandidates,
    capturedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "GET_SWIGGY_PAGE_CONTEXT") {
    sendResponse(extractVisibleContext());
    return true;
  }
  return false;
});
