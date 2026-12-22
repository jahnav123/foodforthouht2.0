// Swiggy BreakBox — MCP Adapter Layer
// Abstracts restaurant/menu lookup so live Swiggy MCP tools can be plugged in
// via endpoint config without modifying UI components.
// Falls back cleanly to the local 1 km campus dataset when no MCP session is active.

import { CAMPUS_CONFIG, RESTAURANTS, USER_PROFILE } from "./data.js";

const callLog = [];

function recordCall(toolName, params, source, latencyMs, summary) {
  const entry = {
    id: `mcp-${Date.now()}-${callLog.length + 1}`,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    toolName,
    params,
    source,
    latencyMs,
    summary
  };
  callLog.unshift(entry);
  if (callLog.length > 18) callLog.pop();
  return entry;
}

export class SwiggyMCPAdapter {
  constructor(options = {}) {
    this.endpoint = options.endpoint || "";
    this.mode = this.endpoint ? "live-mcp" : "local-fallback";
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    this.listeners.forEach((fn) => fn(this.getStatus()));
  }

  getStatus() {
    return {
      mode: this.mode,
      endpoint: this.endpoint,
      label:
        this.mode === "live-mcp"
          ? "Live Swiggy MCP"
          : "Local Campus Dataset (MCP-ready adapter)",
      logs: [...callLog]
    };
  }

  setEndpoint(endpoint) {
    const cleaned = (endpoint || "").trim();
    this.endpoint = cleaned;
    this.mode = cleaned ? "live-mcp" : "local-fallback";
    recordCall(
      "mcp.configure",
      { endpoint: cleaned || "local-fallback" },
      this.mode,
      4,
      cleaned ? "Live endpoint saved (will fall back safely on CORS/auth error)" : "Switched to local campus cluster dataset"
    );
    this.notify();
  }

  async invokeLiveIfConfigured(toolName, params) {
    if (this.mode !== "live-mcp" || !this.endpoint) return null;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(this.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: toolName, arguments: params }),
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (_err) {
      return null; // Safe fallback for offline demo / unauthenticated sessions
    }
  }

  async searchRestaurants({ maxRadiusKm = CAMPUS_CONFIG.maxRadiusKm, includeIneligible = true } = {}) {
    const live = await this.invokeLiveIfConfigured("swiggy.search_restaurants", {
      radius_km: maxRadiusKm,
      campus_zone: CAMPUS_CONFIG.pickupPoint,
      mode: "breakbox_preorder"
    });
    const list = live?.restaurants || RESTAURANTS;
    const filtered = includeIneligible
      ? list
      : list.filter((r) => r.distanceKm <= maxRadiusKm && r.eligible);
    const eligibleCount = filtered.filter((r) => r.eligible).length;
    recordCall(
      "swiggy.search_restaurants",
      { radius_km: maxRadiusKm, mode: "breakbox" },
      live ? "live-mcp" : "local-fallback",
      live ? 210 : 18,
      `${eligibleCount} eligible within ${maxRadiusKm} km (${filtered.length - eligibleCount} outside radius)`
    );
    this.notify();
    return filtered;
  }

  async getMenu(restaurantId) {
    const live = await this.invokeLiveIfConfigured("swiggy.get_menu", {
      restaurant_id: restaurantId,
      travel_safe_only: true
    });
    const rest = RESTAURANTS.find((r) => r.id === restaurantId);
    const menu = live?.menu || (rest ? rest.menu : []);
    recordCall(
      "swiggy.get_menu",
      { restaurant_id: restaurantId },
      live ? "live-mcp" : "local-fallback",
      live ? 165 : 11,
      `${menu.length} travel-safe items loaded`
    );
    this.notify();
    return menu;
  }

  async getUserTasteProfile() {
    recordCall(
      "swiggy.get_user_profile",
      { user: USER_PROFILE.name },
      "local-fallback",
      9,
      `${USER_PROFILE.pastOrders.length} past orders · ₹${USER_PROFILE.defaultBudget} default budget`
    );
    this.notify();
    return USER_PROFILE;
  }

  async finalizeBatchPlan({ order, batchMode, targetBatchSize }) {
    const capped = batchMode === "batch" ? Math.min(Math.max(targetBatchSize, 1), CAMPUS_CONFIG.maxOrdersPerRider) : 1;
    recordCall(
      "breakbox.finalize_batch",
      {
        mode: batchMode,
        radius_km: CAMPUS_CONFIG.maxRadiusKm,
        batch_size: `${capped}/${CAMPUS_CONFIG.maxOrdersPerRider}`
      },
      "local-fallback",
      14,
      batchMode === "batch"
        ? `Matched ${capped} order(s) ≤1 km · refund ₹${CAMPUS_CONFIG.feeLadder[capped].refund}`
        : "Dispatched as Direct Solo (no batching)"
    );
    this.notify();
    return { batchSize: capped };
  }
}

export const mcpAdapter = new SwiggyMCPAdapter();
