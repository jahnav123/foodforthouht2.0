// Swiggy BreakBox Extension — Core rules, Fee/Unit Economics & MCP Response Parsers

export const BRIDGE_URL = "http://127.0.0.1:8787";

export const BREAKBOX_CONFIG = {
  lunchWindow: "11:30 AM – 2:00 PM",
  confirmPopupTime: "10:50 AM",
  prepStartTime: "11:00 AM",
  dispatchTime: "11:25 AM",
  handoffWindow: "11:35 AM – 11:55 AM",
  arrivalTarget: "11:40 AM",
  pickupPoint: "Central Gate — Security Guard Desk",
  maxRadiusKm: 1.0,
  maxOrdersPerRider: 4,
  fullDeliveryFee: 35,
  feeLadder: {
    1: { finalFee: 35, refund: 0, label: "Solo (1/4)" },
    2: { finalFee: 24, refund: 11, label: "Batch (2/4)" },
    3: { finalFee: 18, refund: 17, label: "Batch (3/4)" },
    4: { finalFee: 15, refund: 20, label: "Full batch (4/4)" }
  },
  unitEconomics: {
    aov: 150,
    commissionRate: 0.20,
    riderBase: 42,
    riderPerExtraOrder: 10,
    opsPerOrder: 4,
    pgSupportPerOrder: 5
  }
};

export const FALLBACK_MEALS = [
  {
    id: "demo-paneer-bowl",
    name: "Paneer Tikka Rice Bowl",
    restaurantName: "The Bowl Lab (Demo)",
    price: 149,
    distanceKm: 0.4,
    veg: true,
    tags: ["High protein", "Travels warm"],
    source: "demo"
  },
  {
    id: "demo-soya-wrap",
    name: "Protein Soya Chaap Wrap",
    restaurantName: "Roll Republic (Demo)",
    price: 135,
    distanceKm: 0.6,
    veg: true,
    tags: ["High protein", "Zero spill"],
    source: "demo"
  },
  {
    id: "demo-veg-thali",
    name: "Mini Campus Veg Thali",
    restaurantName: "Annapurna Tiffin (Demo)",
    price: 139,
    distanceKm: 0.7,
    veg: true,
    tags: ["Balanced", "Travels warm"],
    source: "demo"
  },
  {
    id: "demo-chicken-roll",
    name: "Chicken Tikka Roll + Drink",
    restaurantName: "Roll Republic (Demo)",
    price: 155,
    distanceKm: 0.6,
    veg: false,
    tags: ["High protein", "Zero spill"],
    source: "demo"
  }
];

export function computeFeeSettlement(batchMode, batchSize) {
  const full = BREAKBOX_CONFIG.fullDeliveryFee;
  if (batchMode !== "batch") {
    return { upfrontFee: full, finalFee: full, refund: 0, n: 1, label: "Direct Solo" };
  }
  const n = Math.min(Math.max(Number(batchSize) || 1, 1), BREAKBOX_CONFIG.maxOrdersPerRider);
  const tier = BREAKBOX_CONFIG.feeLadder[n];
  return { upfrontFee: full, finalFee: tier.finalFee, refund: tier.refund, n, label: tier.label };
}

export function computeUnitEconomics(batchSize) {
  const n = Math.min(Math.max(Number(batchSize) || 1, 1), BREAKBOX_CONFIG.maxOrdersPerRider);
  const ue = BREAKBOX_CONFIG.unitEconomics;
  const tier = BREAKBOX_CONFIG.feeLadder[n];
  const commission = ue.aov * ue.commissionRate;
  const riderTotal = ue.riderBase + (n - 1) * ue.riderPerExtraOrder;
  const riderPerOrder = riderTotal / n;
  const netCm = commission + tier.finalFee - riderPerOrder - ue.opsPerOrder - ue.pgSupportPerOrder;
  return {
    n,
    studentFee: tier.finalFee,
    refund: tier.refund,
    riderTotal,
    riderPerOrder: Math.round(riderPerOrder * 10) / 10,
    netCm: Math.round(netCm * 10) / 10
  };
}

export function rankCandidateMeals(meals, { budget, diet = "all", mood = "balanced" }) {
  return meals
    .filter((m) => {
      if (diet === "veg" && m.veg === false) return false;
      return true;
    })
    .map((m) => {
      let score = 50;
      const reasons = [];
      if (typeof m.price === "number" && m.price > 0) {
        if (m.price <= budget) {
          score += 22 + Math.min((budget - m.price) / 10, 6);
          reasons.push(`Under ₹${budget}`);
        } else {
          score -= Math.min((m.price - budget) * 0.6, 35);
        }
      }
      if (typeof m.distanceKm === "number") {
        if (m.distanceKm <= BREAKBOX_CONFIG.maxRadiusKm) {
          score += (1.0 - m.distanceKm) * 20;
          reasons.push(`${m.distanceKm} km · warm`);
        } else {
          score -= 25;
          reasons.push(`>1 km`);
        }
      }
      if (m.veg === true) reasons.push("Veg");
      if (mood === "protein" && /protein|paneer|chicken|egg|soya|dal/i.test(`${m.name} ${(m.tags || []).join(" ")}`)) {
        score += 12;
        reasons.push("Protein pick");
      }
      if (mood === "budget" && typeof m.price === "number" && m.price <= budget - 15) {
        score += 12;
        reasons.push("Value pick");
      }
      if (m.source === "live-mcp") {
        score += 5;
        reasons.push("Live MCP");
      } else if (m.source === "swiggy-tab") {
        reasons.push("Open tab");
      }
      return { ...m, score: Math.round(score), reasons: reasons.slice(0, 3) };
    })
    .sort((a, b) => b.score - a.score);
}

// Safely unwraps MCP tool result ({ content: [{ type: "text", text: "..." }] }) into JS objects
export function unwrapMcpResult(mcpResult) {
  if (!mcpResult) return null;
  if (mcpResult.structuredContent) return mcpResult.structuredContent;
  const content = mcpResult.content;
  if (Array.isArray(content)) {
    const parsedPieces = [];
    for (const part of content) {
      if (part?.type === "text" && typeof part.text === "string") {
        try {
          parsedPieces.push(JSON.parse(part.text));
        } catch {
          parsedPieces.push({ text: part.text });
        }
      }
    }
    if (parsedPieces.length === 1) return parsedPieces[0];
    if (parsedPieces.length > 1) return parsedPieces;
  }
  return mcpResult;
}

// Best-effort extractor for addresses/restaurants/menu items from varying live Swiggy MCP schemas
export function extractMealsFromMcpPayload(payload, fallbackRestaurant = "") {
  const meals = [];
  const seen = new Set();

  function walk(node, currentRest = fallbackRestaurant, currentDist = null) {
    if (!node || meals.length >= 20) return;
    if (Array.isArray(node)) {
      node.forEach((child) => walk(child, currentRest, currentDist));
      return;
    }
    if (typeof node !== "object") return;

    const restHint =
      (node.restaurantName || node.restaurant_name || (node.cuisines ? node.name : "")) ||
      currentRest;
    let distHint = currentDist;
    const rawDist = node.distanceKm ?? node.distance_km ?? node.sla?.lastMileTravel ?? node.distance;
    if (typeof rawDist === "number" && rawDist > 0 && rawDist < 30) distHint = Math.round(rawDist * 10) / 10;

    // Dish-like object
    const rawPrice = node.price ?? node.defaultPrice ?? node.costForOne ?? node.amount;
    const name = node.name || node.itemName || node.item_name;
    if (name && typeof name === "string" && rawPrice !== undefined && !node.cuisines) {
      let price = Number(String(rawPrice).replace(/[^\d.]/g, ""));
      if (price > 2500) price = Math.round(price / 100); // paise -> rupees guard
      if (price >= 30 && price <= 2000) {
        const key = `${name.toLowerCase()}-${price}`;
        if (!seen.has(key)) {
          seen.add(key);
          meals.push({
            id: String(node.id || node.itemId || `mcp-${meals.length}`),
            name: name.slice(0, 72),
            restaurantName: restHint || "Swiggy Kitchen",
            price: Math.round(price),
            distanceKm: distHint,
            veg: node.isVeg === 1 || node.isVeg === true || node.veg === true ? true : node.isVeg === 0 || node.isVeg === false ? false : null,
            tags: ["Live Swiggy"],
            source: "live-mcp"
          });
        }
      }
    }

    // Restaurant-like object (when search returns restaurants without dishes yet)
    if (node.name && (node.cuisines || node.avgRating || node.restaurantId || node.sla) && rawPrice === undefined) {
      const rKey = `rest-${node.name.toLowerCase()}`;
      if (!seen.has(rKey) && meals.length < 18) {
        seen.add(rKey);
        const rCost = node.costForTwo ? Math.round(Number(String(node.costForTwo).replace(/[^\d]/g, "")) / 2) : null;
        meals.push({
          id: String(node.id || node.restaurantId || `rest-${meals.length}`),
          restaurantId: node.id || node.restaurantId || null,
          name: `${node.name} (Browse menu)`,
          restaurantName: Array.isArray(node.cuisines) ? node.cuisines.slice(0, 2).join(", ") : "Swiggy Restaurant",
          price: rCost && rCost >= 50 && rCost <= 800 ? rCost : 160,
          distanceKm: distHint,
          veg: node.veg === true ? true : null,
          tags: [node.avgRating ? `★ ${node.avgRating}` : "Swiggy"],
          isRestaurantCard: true,
          source: "live-mcp"
        });
      }
    }

    for (const val of Object.values(node)) {
      if (val && typeof val === "object") walk(val, restHint, distHint);
    }
  }

  walk(payload);
  return meals;
}

export function extractAddressesFromMcpPayload(payload) {
  const results = [];
  function walk(node) {
    if (!node || results.length >= 10) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node !== "object") return;
    const id = node.id || node.addressId || node.address_id;
    const line = node.address || node.addressLine || node.formattedAddress || node.full_address || node.annotation;
    if (id && line && typeof line === "string") {
      results.push({
        id: String(id),
        label: (node.annotation || node.tag || node.name || "Saved Address").slice(0, 28),
        detail: line.slice(0, 80)
      });
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === "object") walk(val);
    }
  }
  walk(payload);
  return results;
}
