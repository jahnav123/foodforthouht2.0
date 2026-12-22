import {
  BREAKBOX_CONFIG,
  BRIDGE_URL,
  FALLBACK_MEALS,
  computeFeeSettlement,
  computeUnitEconomics,
  extractAddressesFromMcpPayload,
  extractMealsFromMcpPayload,
  rankCandidateMeals,
  unwrapMcpResult
} from "./engine.js";

const state = {
  tab: "breakbox", // breakbox | livetab | mcp | ops
  bridgeReachable: false,
  mcpConnected: false,
  tools: [],
  addresses: [],
  selectedAddressId: "",
  searchQuery: "bowl",
  meals: [...FALLBACK_MEALS],
  mealsSource: "demo",
  budget: 160,
  diet: "all",
  mood: "balanced",
  autoDecide: false,
  cart: [],             // [{ ...meal }] — multiple items
  selectedMeal: FALLBACK_MEALS[0], // kept for compat — mirrors cart[0]
  batchMode: "batch", // batch | solo
  batchSize: 4,
  orderStage: "pick", // pick | scheduled | tracking | collected | cancelled
  trackingStep: 0,
  confirmOpen: false,
  confirmCountdown: 18,
  confirmTimer: null,
  autoConfirmed: false,
  pageContext: null,
  selectedToolName: "",
  toolArgsText: "{}",
  toolOutput: "",
  toastTimer: null,
  busy: false
};

const elBody = document.getElementById("spBody");
const elConnPill = document.getElementById("connPill");
const elConnLabel = document.getElementById("connLabel");
const elConnBar = document.getElementById("connBar");
const elModal = document.getElementById("modalRoot");
const elToast = document.getElementById("toastRoot");

function showToast(msg) {
  elToast.textContent = msg;
  elToast.classList.remove("hidden");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => elToast.classList.add("hidden"), 2800);
}

function stopTimer() {
  if (state.confirmTimer) {
    clearInterval(state.confirmTimer);
    state.confirmTimer = null;
  }
}

async function fetchBridge(path, options = {}) {
  const res = await fetch(`${BRIDGE_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function findTool(predicate) {
  return state.tools.find((t) => predicate(t.name.toLowerCase(), (t.description || "").toLowerCase())) || null;
}

async function refreshBridgeStatus() {
  try {
    const status = await fetchBridge("/api/status");
    state.bridgeReachable = true;
    state.mcpConnected = Boolean(status.connected);
    if (state.mcpConnected) {
      const toolsRes = await fetchBridge("/api/tools");
      state.tools = Array.isArray(toolsRes.tools) ? toolsRes.tools : [];
      if (!state.selectedToolName && state.tools[0]) {
        state.selectedToolName = state.tools[0].name;
      }
      await loadLiveAddressesQuietly();
    } else {
      state.tools = [];
    }
  } catch {
    state.bridgeReachable = false;
    state.mcpConnected = false;
    state.tools = [];
  }
  renderHeader();
  renderBody();
}

async function loadLiveAddressesQuietly() {
  const addrTool = findTool((n) => n.includes("address") && (n.includes("get") || n.includes("list") || n.includes("fetch")));
  if (!addrTool) return;
  try {
    const res = await fetchBridge("/api/call", {
      method: "POST",
      body: JSON.stringify({ name: addrTool.name, arguments: {} })
    });
    const unwrapped = unwrapMcpResult(res.result);
    const list = extractAddressesFromMcpPayload(unwrapped);
    if (list.length > 0) {
      state.addresses = list;
      if (!state.selectedAddressId) state.selectedAddressId = list[0].id;
    }
  } catch {
    // non-fatal
  }
}

async function runLiveSearch() {
  if (!state.mcpConnected) {
    showToast("Bridge not connected — showing demo meals");
    return;
  }
  const restTool = findTool((n) => (n.includes("restaurant") || n.includes("dish") || n.includes("menu")) && n.includes("search"))
    || findTool((n) => n.includes("search"));
  if (!restTool) {
    showToast("No search tool found — check MCP Tools tab");
    return;
  }

  state.busy = true;
  renderBody();
  try {
    // Build arguments matching the tool's real inputSchema dynamically
    const schemaProps = restTool.inputSchema?.properties || {};
    const args = {};
    for (const key of Object.keys(schemaProps)) {
      const k = key.toLowerCase();
      if (k.includes("address")) {
        if (state.selectedAddressId) args[key] = state.selectedAddressId;
      } else if (k.includes("query") || k.includes("keyword") || k.includes("search") || k.includes("text")) {
        args[key] = state.searchQuery || "bowl";
      }
    }
    const res = await fetchBridge("/api/call", {
      method: "POST",
      body: JSON.stringify({ name: restTool.name, arguments: args })
    });
    const unwrapped = unwrapMcpResult(res.result);
    const extracted = extractMealsFromMcpPayload(unwrapped);
    if (extracted.length > 0) {
      state.meals = extracted;
      state.mealsSource = "live-mcp";
      state.selectedMeal = extracted[0];
      showToast(`Loaded ${extracted.length} live results via ${restTool.name}`);
    } else {
      state.toolOutput = JSON.stringify(unwrapped, null, 2);
      state.tab = "mcp";
      showToast(`Got live response from ${restTool.name} — inspect in MCP Tools`);
    }
  } catch (err) {
    showToast(`MCP search failed: ${err.message}`);
  } finally {
    state.busy = false;
    renderBody();
  }
}

async function readActiveSwiggyTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const active = tabs[0];
    if (!active?.id) return showToast("No active tab found");
    if (!active.url || !active.url.includes("swiggy.com")) {
      state.pageContext = { isSwiggy: false, url: active.url || "", dishCandidates: [] };
      showToast("Open swiggy.com in the active tab to read live items");
      renderBody();
      return;
    }
    const ctx = await chrome.tabs.sendMessage(active.id, { type: "GET_SWIGGY_PAGE_CONTEXT" });
    state.pageContext = ctx;
    if (ctx?.dishCandidates?.length > 0) {
      showToast(`Found ${ctx.dishCandidates.length} visible item(s) on swiggy.com`);
    } else {
      showToast("Connected to swiggy.com tab (scroll menu or use MCP)");
    }
    renderBody();
  } catch (err) {
    showToast("Reload swiggy.com tab once, then retry");
  }
}

function renderHeader() {
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === state.tab);
  });

  if (state.mcpConnected) {
    elConnPill.className = "conn-pill live";
    elConnLabel.textContent = `LIVE MCP (${state.tools.length})`;
    elConnBar.innerHTML = `
      <span class="muted">Connected to <strong>mcp.swiggy.com/food</strong></span>
      <div class="row">
        <button class="btn ghost sm" id="btnRefreshBridge">↻</button>
        <button class="btn danger sm" id="btnLogout">Logout</button>
      </div>
    `;
    elConnBar.querySelector("#btnLogout").addEventListener("click", async () => {
      await fetchBridge("/auth/logout", { method: "POST" });
      state.mcpConnected = false;
      state.tools = [];
      state.addresses = [];
      state.meals = [...FALLBACK_MEALS];
      state.mealsSource = "demo";
      renderHeader();
      renderBody();
      showToast("Disconnected from Swiggy MCP");
    });
  } else if (state.bridgeReachable) {
    elConnPill.className = "conn-pill";
    elConnLabel.textContent = "Bridge Ready";
    elConnBar.innerHTML = `
      <span class="muted">Local bridge online. Sign in to load live Swiggy data.</span>
      <div class="row">
        <button class="btn sm" id="btnConnectMcp">Connect Swiggy</button>
        <button class="btn ghost sm" id="btnRefreshBridge">↻</button>
      </div>
    `;
    elConnBar.querySelector("#btnConnectMcp").addEventListener("click", () => {
      chrome.tabs.create({ url: `${BRIDGE_URL}/auth/start` });
      showToast("Complete Swiggy OTP login in the opened tab, then tap ↻");
    });
  } else {
    elConnPill.className = "conn-pill";
    elConnLabel.textContent = "Demo / Tab Mode";
    elConnBar.innerHTML = `
      <span class="muted">Run <code>node bridge/server.js</code> for live MCP.</span>
      <button class="btn ghost sm" id="btnRefreshBridge">Retry</button>
    `;
  }

  const refreshBtn = elConnBar.querySelector("#btnRefreshBridge");
  if (refreshBtn) refreshBtn.addEventListener("click", refreshBridgeStatus);
}

function renderBreakBoxTab() {
  const ranked = rankCandidateMeals(state.meals, {
    budget: state.budget,
    diet: state.diet,
    mood: state.mood
  });
  if (state.cart.length === 0 && ranked[0]) state.cart = [ranked[0]];
  const cartTotal = state.cart.reduce((s, m) => s + m.price, 0);
  const settlement = computeFeeSettlement(state.batchMode, state.batchSize);
  const sourceBadge =
    state.mealsSource === "live-mcp"
      ? `<span class="badge live">LIVE MCP</span>`
      : state.mealsSource === "swiggy-tab"
        ? `<span class="badge tab">SWIGGY TAB</span>`
        : `<span class="badge demo">DEMO FALLBACK</span>`;

  if (state.orderStage === "tracking" || state.orderStage === "collected") {
    elBody.innerHTML = `
      <div class="pass-box">
        <div class="row" style="justify-content:space-between;">
          <span style="font-size:10px;opacity:0.75;font-weight:700;">PREPAID PICKUP PASS</span>
          <span class="badge sim">SIMULATED BREAKBOX</span>
        </div>
        <div class="pass-code">BB-402</div>
        <div style="font-size:12px;">${state.cart.map(m => m.name).join(", ")}</div>
        <div style="font-size:10.5px;opacity:0.75;margin-top:3px;">
          📍 ${BREAKBOX_CONFIG.pickupPoint} · ${BREAKBOX_CONFIG.handoffWindow}
        </div>
      </div>

      ${state.autoConfirmed ? `<div class="card" style="background:var(--amber-soft);border-color:rgba(217,119,6,0.3);font-size:11px;color:var(--amber-ink);"><strong>Auto-confirmed:</strong> Missed the 10:50 AM pop-up, so we kept your lunch on track.</div>` : ""}

      <div class="card mint">
        <div class="card-title" style="color:var(--mint-dark);">
          <span>${settlement.refund > 0 ? `₹${settlement.refund} Auto-Refunded` : "Fee Settled"}</span>
          <span class="badge live">${settlement.label}</span>
        </div>
        <div class="muted" style="color:var(--mint-dark);">
          Paid ₹35 upfront → Final fee <strong>₹${settlement.finalFee}</strong> ${settlement.refund > 0 ? "(Option B refund simulated)" : "(solo run guaranteed)"}.
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>Delivery Stage</span></div>
        <div class="muted">
          ${state.orderStage === "collected"
            ? "✅ <strong>Collected at guard desk!</strong> Zero waiting time."
            : state.trackingStep === 0
              ? "🍳 <strong>11:00 AM</strong> · Kitchen cooking synchronized batch ticket."
              : state.trackingStep === 1
                ? `🛵 <strong>11:25 AM</strong> · Rider picked up ${settlement.n}/4 bags (≤1 km).`
                : "📦 <strong>11:38 AM</strong> · Dropped at Central Guard Desk with photo proof!"}
        </div>
        <div style="margin-top:9px;display:flex;gap:6px;">
          ${state.orderStage === "collected"
            ? `<button class="btn" id="btnNewOrder">Start New Demo</button>`
            : state.trackingStep < 2
              ? `<button class="btn" id="btnAdvTrack">${state.trackingStep === 0 ? "Advance → Rider Picked Up" : "Advance → Dropped at Guard Desk"}</button>`
              : `<button class="btn mint" id="btnMarkCollected">✓ Mark Collected</button>`}
        </div>
      </div>
    `;

    const adv = elBody.querySelector("#btnAdvTrack");
    if (adv) adv.addEventListener("click", () => { state.trackingStep += 1; renderBody(); });
    const col = elBody.querySelector("#btnMarkCollected");
    if (col) col.addEventListener("click", () => { state.orderStage = "collected"; renderBody(); });
    const rst = elBody.querySelector("#btnNewOrder");
    if (rst) rst.addEventListener("click", () => { state.orderStage = "pick"; state.trackingStep = 0; state.autoConfirmed = false; state.cart = []; state.selectedMeal = FALLBACK_MEALS[0]; renderBody(); });
    return;
  }

  if (state.orderStage === "cancelled") {
    elBody.innerHTML = `
      <div class="card" style="text-align:center;padding:20px 14px;">
        <div style="font-size:28px;margin-bottom:6px;">↩️</div>
        <div style="font-weight:800;font-size:14px;margin-bottom:4px;">Cancelled Before Cooking</div>
        <div class="muted" style="margin-bottom:12px;">Zero food wasted · Full refund of ₹${cartTotal + 35} simulated.</div>
        <button class="btn" id="btnResumePick">Back to BreakBox</button>
      </div>
    `;
    elBody.querySelector("#btnResumePick").addEventListener("click", () => { state.orderStage = "pick"; renderBody(); });
    return;
  }

  elBody.innerHTML = `
    <!-- Search & Live Data Card -->
    <div class="card">
      <div class="card-title">
        <span>1. Source Meals</span>
        ${sourceBadge}
      </div>
      ${state.addresses.length > 0 ? `
        <select class="select" id="addrSelect" style="margin-bottom:6px;">
          ${state.addresses.map((a) => `<option value="${a.id}" ${a.id === state.selectedAddressId ? "selected" : ""}>${a.label} — ${a.detail}</option>`).join("")}
        </select>
      ` : ""}
      <div class="row">
        <input class="input" id="searchInput" placeholder="Search food (e.g. bowl, roll, thali)" value="${state.searchQuery}" />
        <button class="btn sm" id="btnSearchMcp" ${state.busy ? "disabled" : ""}>${state.busy ? "..." : "Search"}</button>
      </div>
      <div class="row" style="margin-top:6px;">
        <button class="btn ghost sm" style="flex:1;" id="btnPullTab">Read Open swiggy.com Tab</button>
      </div>
    </div>

    <!-- AI Preferences -->
    <div class="card orange">
      <div class="card-title">
        <span>2. Budget & AI “Decide for me”</span>
        <span class="badge sim">₹${state.budget}</span>
      </div>
      <input type="range" id="budgetSlider" min="100" max="1000" step="1" value="${state.budget}" style="width:100%;accent-color:var(--swiggy);" />
      <div class="chip-row" style="margin-top:6px;">
        ${[["all", "All"], ["veg", "Veg"]].map(([id, lbl]) => `<button class="chip ${state.diet === id ? "active" : ""}" data-diet="${id}">${lbl}</button>`).join("")}
        ${[["balanced", "Balanced"], ["protein", "Protein"], ["budget", "Savings"]].map(([id, lbl]) => `<button class="chip ${state.mood === id ? "active" : ""}" data-mood="${id}">${lbl}</button>`).join("")}
      </div>
      <div class="row" style="margin-top:8px;justify-content:space-between;">
        <span class="muted">AI auto-pick best warm meal in budget:</span>
        <button class="btn sm" id="btnAiPick">✨ Pick for me</button>
      </div>
    </div>

    <!-- Candidate Meals -->
    <div class="card">
      <div class="card-title">
        <span>3. Pick Lunch (${ranked.length})</span>
        ${sourceBadge}
      </div>
      ${ranked.slice(0, 5).map((m) => `
        <div class="meal-item ${state.cart.some(c => c.id === m.id) ? "selected" : ""}" data-meal-id="${m.id}">
          <div class="meal-head">
            <div>
              <div class="meal-title">${m.name}</div>
              <div class="muted">${m.restaurantName}</div>
            </div>
            <div class="meal-price">₹${m.price}</div>
          </div>
          <div class="chip-row">
            ${m.reasons.map((r) => `<span class="badge">${r}</span>`).join("")}
          </div>
          <div class="row" style="justify-content:flex-end;">
            <button class="btn ${state.cart.some(c => c.id === m.id) ? "mint" : "ghost"} sm" data-choose-id="${m.id}">
              ${state.cart.some(c => c.id === m.id) ? "✓ Added — Remove" : "Add +"}
            </button>
          </div>
        </div>
      `).join("")}
    </div>

    <!-- BreakBox Checkout & Option B Simulator -->
    <div class="card">
      <div class="card-title">
        <span>4. BreakBox Checkout</span>
        <span class="badge sim">SIMULATED LAYER</span>
      </div>
      <div class="opt-card ${state.batchMode === "batch" ? "selected" : ""}" data-bmode="batch">
        <div class="row" style="justify-content:space-between;">
          <strong>Batch & Save (invisible)</strong>
          <span class="badge live">Up to ₹20 back</span>
        </div>
        <div class="muted">≤1 km cluster, max 4 orders/rider. Pay ₹35 upfront; auto-refund at 10:50 AM if matched.</div>
      </div>
      <div class="opt-card ${state.batchMode === "solo" ? "selected" : ""}" data-bmode="solo">
        <div class="row" style="justify-content:space-between;">
          <strong>Direct (Solo)</strong>
          <span class="badge">₹35 flat</span>
        </div>
        <div class="muted">Unbatched rider dispatch straight to guard desk.</div>
      </div>

      ${state.batchMode === "batch" ? `
        <div class="notice-box" style="margin-top:8px;font-size:11px;">
          ✓ You'll be matched automatically with nearby orders (≤1 km). If matched, up to <strong>₹20 auto-refunds</strong> at 10:50 AM — no action needed from you.
        </div>
      ` : ""}

      <div style="margin-top:9px;">
        ${state.cart.map(m => `<div class="bill-row"><span>${m.name.slice(0, 28)}</span><span>₹${m.price}</span></div>`).join("")}
        ${state.cart.length > 1 ? `<div class="bill-row" style="border-top:1px dashed var(--line);margin-top:3px;padding-top:4px;font-weight:700;"><span>Items subtotal (${state.cart.length})</span><span>₹${cartTotal}</span></div>` : ""}
        <div class="bill-row"><span>Delivery fee (charged upfront)</span><span>₹35</span></div>
        <div class="bill-row total"><span>Prepaid now</span><span>₹${cartTotal + 35}</span></div>
        ${state.batchMode === "batch" ? `<div class="bill-row refund"><span>Est. auto-refund (${settlement.n}/4)</span><span>− ₹${settlement.refund}</span></div>` : ""}
      </div>

      <button class="btn" style="margin-top:9px;" id="btnSchedule">
        Schedule Pre-Order & Trigger 10:50 AM Pop-up
      </button>
    </div>
  `;

  const addrSelect = elBody.querySelector("#addrSelect");
  if (addrSelect) addrSelect.addEventListener("change", (e) => { state.selectedAddressId = e.target.value; });
  elBody.querySelector("#searchInput").addEventListener("input", (e) => { state.searchQuery = e.target.value; });
  elBody.querySelector("#btnSearchMcp").addEventListener("click", runLiveSearch);
  elBody.querySelector("#btnPullTab").addEventListener("click", async () => {
    await readActiveSwiggyTab();
    if (state.pageContext?.dishCandidates?.length) {
      state.meals = state.pageContext.dishCandidates
        .filter(d => d.price >= 40 && d.price <= 400)
        .map((d, i) => ({
          id: `tab-${i}`,
          name: d.name,
          restaurantName: state.pageContext.restaurantName || "Active swiggy.com tab",
          price: d.price,
          distanceKm: null,
          veg: null,
          tags: ["Open Tab"],
          source: "swiggy-tab"
        }));
      if (state.meals.length === 0) {
        showToast("No individual menu items found — scroll to the menu section and retry");
        return;
      }
      state.mealsSource = "swiggy-tab";
      state.selectedMeal = state.meals[0];
      state.cart = [state.meals[0]];
      renderBody();
    }
  });
  elBody.querySelector("#budgetSlider").addEventListener("input", (e) => {
    state.budget = Number(e.target.value);
    renderBody();
  });
  elBody.querySelectorAll("[data-diet]").forEach((b) => b.addEventListener("click", () => { state.diet = b.dataset.diet; renderBody(); }));
  elBody.querySelectorAll("[data-mood]").forEach((b) => b.addEventListener("click", () => { state.mood = b.dataset.mood; renderBody(); }));
  elBody.querySelector("#btnAiPick").addEventListener("click", () => {
    if (ranked[0]) {
      state.cart = [ranked[0]];
      state.selectedMeal = ranked[0];
      state.autoDecide = true;
      showToast(`AI picked ${ranked[0].name} (₹${ranked[0].price})`);
      renderBody();
    }
  });
  elBody.querySelectorAll("[data-choose-id]").forEach((b) => b.addEventListener("click", () => {
    const found = state.meals.find((m) => m.id === b.dataset.chooseId);
    if (found) {
      const idx = state.cart.findIndex(c => c.id === found.id);
      if (idx >= 0) state.cart.splice(idx, 1);
      else state.cart.push(found);
      state.selectedMeal = state.cart[0] || FALLBACK_MEALS[0];
      renderBody();
    }
  }));
  elBody.querySelectorAll("[data-bmode]").forEach((c) => c.addEventListener("click", () => { state.batchMode = c.dataset.bmode; renderBody(); }));
  elBody.querySelectorAll("[data-bn]").forEach((b) => b.addEventListener("click", () => { state.batchSize = Number(b.dataset.bn); renderBody(); }));
  elBody.querySelector("#btnSchedule").addEventListener("click", () => openConfirmModal());
}

function openConfirmModal() {
  stopTimer();
  state.confirmOpen = true;
  state.confirmCountdown = 18;
  const itemNames = state.cart.map(m => m.name).join(", ");
  try {
    chrome.runtime.sendMessage({
      type: "SHOW_BREAKBOX_NOTIFICATION",
      title: "Swiggy BreakBox · 10:50 AM Confirm",
      message: `Confirm, edit, or cancel ${itemNames} before 11:00 AM prep starts.`
    });
  } catch {
    // ignore notification errors
  }
  renderModal();
  state.confirmTimer = setInterval(() => {
    state.confirmCountdown -= 1;
    if (state.confirmCountdown <= 0) {
      confirmOrder(true);
    } else {
      const cd = elModal.querySelector("#cdVal");
      if (cd) cd.textContent = `00:${String(state.confirmCountdown).padStart(2, "0")}`;
    }
  }, 1000);
}

function confirmOrder(byTimer = false) {
  stopTimer();
  state.confirmOpen = false;
  state.autoConfirmed = byTimer;
  state.orderStage = "tracking";
  state.trackingStep = 0;
  renderModal();
  renderBody();
  const s = computeFeeSettlement(state.batchMode, state.batchSize);
  showToast(byTimer ? "Auto-confirmed! Lunch on the way." : s.refund > 0 ? `Confirmed! ₹${s.refund} auto-refunded.` : "Confirmed!");
}

function renderModal() {
  if (!state.confirmOpen) {
    elModal.classList.add("hidden");
    elModal.innerHTML = "";
    return;
  }
  const chosen = state.cart[0] || FALLBACK_MEALS[0];
  const cartTotal = state.cart.reduce((s, m) => s + m.price, 0);
  const s = computeFeeSettlement(state.batchMode, state.batchSize);
  elModal.classList.remove("hidden");
  elModal.innerHTML = `
    <div class="modal-card">
      <div class="row" style="justify-content:space-between;margin-bottom:6px;">
        <span class="badge sim">10:50 AM · BEFORE PREP</span>
        <span class="badge demo">⏱ <span id="cdVal">00:${String(state.confirmCountdown).padStart(2, "0")}</span></span>
      </div>
      <div style="font-size:15px;font-weight:800;margin-bottom:4px;">Ready to start cooking?</div>
      <p class="muted" style="margin-bottom:8px;">
        <strong>${state.cart.map(m => m.name).join(", ")}</strong> starts prepping at <strong>11:00 AM</strong>. If missed, it <strong>auto-confirms</strong> so you don't miss lunch.
      </p>
      <div class="card mint" style="padding:8px 10px;margin-bottom:10px;font-size:11px;color:var(--mint-dark);">
        ${state.batchMode === "batch"
          ? s.refund > 0
            ? `Matched <strong>${s.n}/4 orders ≤1 km</strong>! Fee drops ₹35 → <strong>₹${s.finalFee}</strong> (₹${s.refund} auto-refunded).`
            : "Solo run (1/4): your order still goes through at ₹35."
          : "Direct Solo dispatch ready at ₹35 flat."}
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        <button class="btn" id="mConfirm">Confirm & Start Cooking</button>
        <div class="row">
          <button class="btn ghost" id="mEdit">Edit Order</button>
          <button class="btn danger" id="mCancel">Cancel · Refund</button>
        </div>
        <button class="btn ghost sm" style="width:100%;border-style:dashed;" id="mExpire">Simulate missed pop-up (auto-confirm)</button>
      </div>
    </div>
  `;
  elModal.querySelector("#mConfirm").addEventListener("click", () => confirmOrder(false));
  elModal.querySelector("#mExpire").addEventListener("click", () => confirmOrder(true));
  elModal.querySelector("#mEdit").addEventListener("click", () => { stopTimer(); state.confirmOpen = false; renderModal(); });
  elModal.querySelector("#mCancel").addEventListener("click", () => { stopTimer(); state.confirmOpen = false; state.orderStage = "cancelled"; renderModal(); renderBody(); });
}

function renderLiveTabInspector() {
  const ctx = state.pageContext;
  elBody.innerHTML = `
    <div class="card">
      <div class="card-title">
        <span>Active swiggy.com Tab</span>
        <span class="badge tab">READ-ONLY</span>
      </div>
      <p class="muted" style="margin-bottom:8px;">
        Pulls visible restaurant heading & ₹ prices straight from your open Swiggy tab without changing Swiggy's layout or touching login/payment data.
      </p>
      <button class="btn" id="btnScanTab">Scan Current Tab</button>
    </div>

    ${ctx ? `
      <div class="card">
        <div class="card-title"><span>Captured Context</span><span class="badge">${ctx.capturedAt || "now"}</span></div>
        <div class="muted"><strong>Swiggy tab:</strong> ${ctx.isSwiggy ? "Yes" : "No"}</div>
        <div class="muted"><strong>Restaurant:</strong> ${ctx.restaurantName || "(not detected)"}</div>
        <div class="muted"><strong>Items found:</strong> ${ctx.dishCandidates?.length || 0}</div>
        ${ctx.dishCandidates?.length ? `
          <div style="margin-top:8px;">
            ${ctx.dishCandidates.map((d) => `<div class="bill-row"><span>${d.name}</span><strong>₹${d.price}</strong></div>`).join("")}
          </div>
          <button class="btn mint" style="margin-top:9px;" id="btnUseTabItems">Load These Into BreakBox</button>
        ` : ""}
      </div>
    ` : ""}
  `;
  elBody.querySelector("#btnScanTab").addEventListener("click", readActiveSwiggyTab);
  const useBtn = elBody.querySelector("#btnUseTabItems");
  if (useBtn) {
    useBtn.addEventListener("click", () => {
      state.meals = state.pageContext.dishCandidates
        .filter(d => d.price >= 40 && d.price <= 400)
        .map((d, i) => ({
          id: `tab-${i}`,
          name: d.name,
          restaurantName: state.pageContext.restaurantName || "Active swiggy.com tab",
          price: d.price,
          distanceKm: null,
          veg: null,
          tags: ["Open Tab"],
          source: "swiggy-tab"
        }));
      state.mealsSource = "swiggy-tab";
      state.selectedMeal = state.meals[0];
      state.cart = [state.meals[0]];
      state.tab = "breakbox";
      renderHeader();
      renderBody();
      showToast("Loaded active tab items into BreakBox");
    });
  }
}

function renderMcpToolsTab() {
  if (!state.mcpConnected) {
    elBody.innerHTML = `
      <div class="card">
        <div class="card-title"><span>Live Swiggy Food MCP</span><span class="badge demo">OFFLINE</span></div>
        <p class="muted" style="margin-bottom:8px;">
          Start the local OAuth 2.1 + PKCE bridge to inspect all real tools from <code>https://mcp.swiggy.com/food</code>:
        </p>
        <pre class="pre-json" style="margin-bottom:9px;">node bridge/server.js</pre>
        <button class="btn" id="btnRetryMcp">Check Bridge / Connect</button>
      </div>
    `;
    elBody.querySelector("#btnRetryMcp").addEventListener("click", async () => {
      await refreshBridgeStatus();
      if (state.bridgeReachable && !state.mcpConnected) {
        chrome.tabs.create({ url: `${BRIDGE_URL}/auth/start` });
      }
    });
    return;
  }

  const selectedTool = state.tools.find((t) => t.name === state.selectedToolName) || state.tools[0];
  elBody.innerHTML = `
    <div class="card">
      <div class="card-title"><span>Live Tools (${state.tools.length})</span><span class="badge live">LIVE MCP</span></div>
      <select class="select" id="toolSelect">
        ${state.tools.map((t) => `<option value="${t.name}" ${t.name === selectedTool?.name ? "selected" : ""}>${t.name}</option>`).join("")}
      </select>
      <div class="muted" style="margin-top:6px;">${selectedTool?.description || "Select a tool to inspect or invoke."}</div>
      <div class="muted" style="margin-top:8px;font-weight:700;">JSON arguments:</div>
      <textarea class="textarea" id="toolArgs">${state.toolArgsText}</textarea>
      <button class="btn" style="margin-top:8px;" id="btnRunTool">Invoke Live Tool</button>
      ${state.toolOutput ? `<pre class="pre-json">${state.toolOutput}</pre>` : ""}
    </div>
  `;

  elBody.querySelector("#toolSelect").addEventListener("change", (e) => {
    state.selectedToolName = e.target.value;
    state.toolArgsText = "{}";
    renderBody();
  });
  elBody.querySelector("#toolArgs").addEventListener("input", (e) => {
    state.toolArgsText = e.target.value;
  });
  elBody.querySelector("#btnRunTool").addEventListener("click", async () => {
    try {
      const parsedArgs = JSON.parse(state.toolArgsText || "{}");
      const res = await fetchBridge("/api/call", {
        method: "POST",
        body: JSON.stringify({ name: selectedTool.name, arguments: parsedArgs })
      });
      state.toolOutput = JSON.stringify(unwrapMcpResult(res.result), null, 2);
      showToast(`Live call OK (${res.latencyMs}ms)`);
      renderBody();
    } catch (err) {
      state.toolOutput = `Error: ${err.message}`;
      showToast("Tool call error");
      renderBody();
    }
  });
}

function renderOpsMathTab() {
  const effectiveN = state.batchMode === "batch" ? state.batchSize : 1;
  const slots = [0, 1, 2, 3].map((i) => (
    i < effectiveN
      ? `<div class="bag-slot filled"><strong>Bag ${i + 1}/4</strong><br/>${i === 0 ? "Your Order (BB-402)" : "Campus Co-order ≤1 km"}</div>`
      : `<div class="bag-slot">Slot ${i + 1}/4<br/>Open</div>`
  )).join("");

  elBody.innerHTML = `
    <div class="card">
      <div class="card-title"><span>Simulate Matched Batch Size</span><span class="badge sim">DEMO CONTROL</span></div>
      <div class="muted" style="margin-bottom:8px;">In the real app, this is determined automatically by how many students in the same 1 km zone order during the same window. Toggle here to see the refund & economics change.</div>
      <div class="batch-grid">
        ${[1, 2, 3, 4].map((n) => {
          const t = BREAKBOX_CONFIG.feeLadder[n];
          return `<button class="bpill ${state.batchSize === n ? "active" : ""}" data-bn="${n}"><strong>${n}/4</strong><span style="font-size:9px;display:block;">−₹${t.refund}</span></button>`;
        }).join("")}
      </div>
    </div>

    <div class="card">
      <div class="card-title"><span>Max 4-Bag Rider Cap</span><span class="badge sim">≤ 1 KM</span></div>
      <div class="slot-grid">${slots}</div>
    </div>

    <div class="card">
      <div class="card-title"><span>Unit Economics (₹150 AOV · 20% Comm)*</span></div>
      <table class="table">
        <thead><tr><th>Run</th><th>Fee (Ref)</th><th>Rider/Ord</th><th>Net CM</th></tr></thead>
        <tbody>
          ${[1, 2, 3, 4].map((n) => {
            const u = computeUnitEconomics(n);
            return `<tr class="${n === effectiveN ? "hl" : ""}">
              <td>${n}/4</td>
              <td>₹${u.studentFee} ${u.refund ? `(−₹${u.refund})` : ""}</td>
              <td>₹${u.riderPerOrder}</td>
              <td style="color:var(--mint-dark);font-weight:800;">+₹${u.netCm}</td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>
      <p class="muted" style="margin-top:6px;">*Illustrative pilot assumptions vs ~₹12 baseline single peak order (₹48 rider payout). Fixed drop at Central Guard Desk.</p>
    </div>
  `;

  elBody.querySelectorAll("[data-bn]").forEach((b) => b.addEventListener("click", () => { state.batchSize = Number(b.dataset.bn); renderBody(); }));
}

function renderBody() {
  if (state.tab === "breakbox") renderBreakBoxTab();
  else if (state.tab === "livetab") renderLiveTabInspector();
  else if (state.tab === "mcp") renderMcpToolsTab();
  else renderOpsMathTab();
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.tab = btn.dataset.tab;
    renderHeader();
    renderBody();
  });
});

renderHeader();
renderBody();
refreshBridgeStatus();
