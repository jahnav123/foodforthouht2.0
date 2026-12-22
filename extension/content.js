// Read-only helper that inspects visible restaurant/menu text on the active swiggy.com tab.
// Never modifies Swiggy's DOM, never touches auth tokens, cookies, OTPs, or payment fields.

const PROMO_PATTERNS = /cashback|flat|off|discount|coupon|code|free delivery|use code|offer|save|upto|up to|extra|bonus|reward|scratch/i;
const CUISINE_TAGS = /^(south indian|north indian|chinese|italian|pizza|burger|biryani|rolls|wraps|desserts|beverages|starters|main course|breads|rice|noodles|pasta|salads|soups|snacks|combos|thalis|dosas|idli|veg|non-veg|pure veg|egg)$/i;

function extractVisibleContext() {
  const url = window.location.href;
  const title = document.title;
  const isSwiggy = /(^|\.)swiggy\.com$/i.test(window.location.hostname);

  // Restaurant name: try meta tag first, then og:title, then page title, then h1
  let restaurantName = "";
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle?.content) {
    restaurantName = ogTitle.content.replace(/\s*[\|\-–].*$/, "").trim().slice(0, 80);
  }
  if (!restaurantName) {
    // Page title on Swiggy restaurant pages is usually "Restaurant Name | Swiggy"
    const titleTag = document.title || "";
    const titlePart = titleTag.split(/[\|\-–]/)[0].trim();
    if (titlePart && titlePart.toLowerCase() !== "swiggy") {
      restaurantName = titlePart.slice(0, 80);
    }
  }
  if (!restaurantName) {
    const h1 = document.querySelector("h1");
    if (h1) restaurantName = h1.textContent.trim().slice(0, 80);
  }

  // Menu items: look for elements that have a name-like text AND a ₹ price nearby
  const dishCandidates = [];
  const seen = new Set();
  const candidates = document.querySelectorAll("div, section, li");

  for (const el of candidates) {
    if (dishCandidates.length >= 12) break;
    if (el.children.length > 10) continue;

    const text = (el.innerText || "").replace(/\s+/g, " ").trim();
    if (text.length < 8 || text.length > 160) continue;

    // Skip promotional / offer elements
    if (PROMO_PATTERNS.test(text)) continue;

    const priceMatch = text.match(/₹\s?(\d{2,4})/);
    if (!priceMatch) continue;
    const price = Number(priceMatch[1]);
    if (price < 40 || price > 1200) continue;

    // Extract name — everything before the ₹ sign
    let nameGuess = text.split(/₹/)[0]
      .replace(/\b(ADD|CUSTOMISABLE|BESTSELLER|PURE VEG|NEW|VEG|NON-VEG)\b/gi, "")
      .trim()
      .slice(0, 64);

    if (nameGuess.length < 4) continue;

    // Skip if name is just a cuisine category label
    if (CUISINE_TAGS.test(nameGuess.trim())) continue;

    // Skip if name looks like a promo
    if (PROMO_PATTERNS.test(nameGuess)) continue;

    // Skip if name is all caps and short (likely a section header like "STARTERS")
    if (nameGuess === nameGuess.toUpperCase() && nameGuess.length < 20) continue;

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
