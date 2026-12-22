import { CAMPUS_CONFIG, RESTAURANTS, USER_PROFILE } from "./data.js";
import { mcpAdapter } from "./mcp-adapter.js";
import {
  buildRiderManifest,
  computeFeeSettlement,
  computeUnitEconomics,
  pickAutoOrderMeal,
  rankMeals
} from "./engine.js";

const STEPS = [
  { id: "setup", label: "1. Setup" },
  { id: "discover", label: "2. AI Picks" },
  { id: "checkout", label: "3. Checkout" },
  { id: "scheduled", label: "4. Confirm" },
  { id: "tracking", label: "5. Pickup" }
];

const state = {
  screen: "setup", // setup | discover | checkout | scheduled | tracking | collected | cancelled
  discoverTab: "ai", // ai | restaurants
  consoleTab: "controls",
  restaurants: [],
  userProfile: USER_PROFILE,
  budget: USER_PROFILE.defaultBudget,
  diet: "all",
  mood: "balanced",
  autoDecide: false,
  cart: [], // [{ restaurant, item }]
  selectedRestaurant: null, // kept for console/manifest compatibility — mirrors cart[0]
  selectedItem: null,       // mirrors cart[0]
  aiPick: null,
  batchMode: "batch", // batch | solo
  simulatedBatchSize: 4, // 1..4 for Option B demo
  orderCode: "BB-402",
  orderPlaced: false,
  confirmModalOpen: false,
  confirmCountdown: 18,
  confirmTimerId: null,
  autoConfirmedByTimer: false,
  trackingStage: 0, // 0: cooking, 1: rider picked up, 2: dropped at guard desk
  toastTimerId: null
};

const elScreen = document.getElementById("appScreen");
const elFooter = document.getElementById("appFooter");
const elSteps = document.getElementById("appSteps");
const elModal = document.getElementById("modalRoot");
const elToast = document.getElementById("toastRoot");
const elConsoleBody = document.getElementById("consoleBody");
const elPhoneClock = document.getElementById("phoneClock");
const elMcpStatusText = document.getElementById("mcpStatusText");

function showToast(msg) {
  elToast.textContent = msg;
  elToast.classList.remove("hidden");
  clearTimeout(state.toastTimerId);
  state.toastTimerId = setTimeout(() => elToast.classList.add("hidden"), 3000);
}

function stopConfirmTimer() {
  if (state.confirmTimerId) {
    clearInterval(state.confirmTimerId);
    state.confirmTimerId = null;
  }
}

function ensureSelectedMeal() {
  if (state.cart.length > 0) {
    state.selectedRestaurant = state.cart[0].restaurant;
    state.selectedItem = state.cart[0].item;
    return;
  }
  const ranked = rankMeals({
    restaurants: state.restaurants,
    userProfile: state.userProfile,
    budget: state.budget,
    diet: state.diet,
    mood: state.mood
  });
  const pick = ranked[0];
  if (pick) {
    state.cart = [{ restaurant: pick.restaurant, item: pick.item }];
    state.selectedRestaurant = pick.restaurant;
    state.selectedItem = pick.item;
    state.aiPick = pick;
  }
}

function cartTotal() {
  return state.cart.reduce((s, e) => s + e.item.price, 0);
}

function cartItemNames() {
  return state.cart.map(e => e.item.name).join(", ");
}

function toggleCartItem(restaurant, item) {
  const idx = state.cart.findIndex(e => e.item.id === item.id);
  if (idx >= 0) {
    state.cart.splice(idx, 1);
  } else {
    state.cart.push({ restaurant, item });
  }
  // keep selectedItem/selectedRestaurant mirrors in sync
  if (state.cart.length > 0) {
    state.selectedRestaurant = state.cart[0].restaurant;
    state.selectedItem = state.cart[0].item;
  } else {
    state.selectedRestaurant = null;
    state.selectedItem = null;
  }
}

function getCurrentClockLabel() {
  switch (state.screen) {
    case "setup": return "9:45 AM";
    case "discover": return "9:47 AM";
    case "checkout": return "9:49 AM";
    case "scheduled": return state.confirmModalOpen ? "10:50 AM" : "9:50 AM";
    case "tracking": return state.trackingStage === 0 ? "11:04 AM" : state.trackingStage === 1 ? "11:26 AM" : "11:38 AM";
    case "collected": return "11:44 AM";
    case "cancelled": return "10:51 AM";
    default: return "9:45 AM";
  }
}

function renderStepsBar() {
  const order = ["setup", "discover", "checkout", "scheduled", "tracking"];
  const idx = state.screen === "collected" ? 5 : order.indexOf(state.screen);
  elSteps.innerHTML = STEPS.map((s, i) => {
    const cls = i < idx ? "done" : i === idx ? "active" : "";
    return `<div class="app-step-bar ${cls}" title="${s.label}"></div>`;
  }).join("");
}

function formatDietDot(diet) {
  return `<span class="diet-dot ${diet === "non-veg" ? "non-veg" : ""}" title="${diet}"></span>`;
}

function renderSetupScreen() {
  elScreen.innerHTML = `
    <div class="hero-card">
      <div class="hero-badge">⚡ Fixed campus lunch · Prepaid</div>
      <h1 class="hero-title">Swiggy BreakBox</h1>
      <p class="hero-desc">
        Pre-order for the <strong>${CAMPUS_CONFIG.lunchWindow.label}</strong> window. Pick up warm food at the guard desk—pay ₹35 now, auto-refund up to ₹20 when batched.
      </p>
      <div class="hero-metrics">
        <div class="hero-metric">
          <strong>≤ 1 km</strong>
          <span>Pickup radius</span>
        </div>
        <div class="hero-metric">
          <strong>Max 4</strong>
          <span>Orders / rider</span>
        </div>
        <div class="hero-metric">
          <strong>₹15–35</strong>
          <span>Delivery fee</span>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>Your Lunch Window & Pickup</span>
        <span class="reason-chip orange">Same for all</span>
      </div>
      <div class="card-sub">
        <strong>${CAMPUS_CONFIG.lunchWindow.label}</strong> · Drop target <strong>${CAMPUS_CONFIG.lunchWindow.arrivalTarget}</strong><br />
        📍 ${CAMPUS_CONFIG.pickupPoint}
      </div>
    </div>

    <div class="card">
      <div class="range-wrap">
        <div class="range-top">
          <span>Lunch budget</span>
          <span class="budget-value" id="budgetLabel">₹${state.budget}</span>
        </div>
        <input type="range" id="budgetRange" min="110" max="1000" step="1" value="${state.budget}" />
        <div class="card-sub">AI prioritizes nearby warm meals under this cap.</div>
      </div>
    </div>

    <div class="card">
      <div class="card-title"><span>Dietary filter</span></div>
      <div class="pill-row">
        <button class="chip-btn ${state.diet === "all" ? "active" : ""}" data-diet="all">All meals</button>
        <button class="chip-btn mint ${state.diet === "veg" ? "active" : ""}" data-diet="veg">Pure Veg</button>
        <button class="chip-btn ${state.diet === "high-protein" ? "active" : ""}" data-diet="high-protein">High Protein (20g+)</button>
      </div>
    </div>

    <div class="card ai-card">
      <div class="toggle-row">
        <div>
          <div class="card-title" style="margin-bottom:2px;">✨ AI “Decide for me” mode</div>
          <div class="card-sub">AI picks based on your past orders, budget & warmth—still asks you to confirm before cooking starts.</div>
        </div>
        <label class="switch" aria-label="Toggle AI Decide for me">
          <input type="checkbox" id="autoDecideToggle" ${state.autoDecide ? "checked" : ""} />
          <span class="slider"></span>
        </label>
      </div>
      <div style="margin-top:10px;">
        <div class="card-sub" style="margin-bottom:6px;font-weight:700;color:var(--ink-2);">Today's preference:</div>
        <div class="pill-row">
          ${[
            ["balanced", "Balanced"],
            ["protein", "Protein"],
            ["budget", "Max Savings"],
            ["light", "Light"]
          ].map(([id, label]) => `<button class="chip-btn ${state.mood === id ? "active" : ""}" data-mood="${id}">${label}</button>`).join("")}
        </div>
      </div>
    </div>
  `;

  elFooter.classList.remove("hidden");
  elFooter.innerHTML = `
    <button class="btn-primary" id="btnStartDiscover">
      ${state.autoDecide ? "✨ Let AI Pick My Lunch →" : "Find Smart Meals (≤ 1 km) →"}
    </button>
  `;

  elScreen.querySelector("#budgetRange").addEventListener("input", (e) => {
    state.budget = Number(e.target.value);
    elScreen.querySelector("#budgetLabel").textContent = `₹${state.budget}`;
  });
  elScreen.querySelectorAll("[data-diet]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.diet = btn.dataset.diet;
      renderAll();
    });
  });
  elScreen.querySelectorAll("[data-mood]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.mood = btn.dataset.mood;
      renderAll();
    });
  });
  elScreen.querySelector("#autoDecideToggle").addEventListener("change", (e) => {
    state.autoDecide = e.target.checked;
    renderAll();
  });
  elFooter.querySelector("#btnStartDiscover").addEventListener("click", async () => {
    await mcpAdapter.getUserTasteProfile();
    if (state.autoDecide) {
      const pick = pickAutoOrderMeal({
        restaurants: state.restaurants,
        userProfile: state.userProfile,
        budget: state.budget,
        diet: state.diet,
        mood: state.mood
      });
      if (pick) {
        state.aiPick = pick;
        state.cart = [{ restaurant: pick.restaurant, item: pick.item }];
        state.selectedRestaurant = pick.restaurant;
        state.selectedItem = pick.item;
        await mcpAdapter.getMenu(pick.restaurant.id);
        showToast(`AI picked ${pick.item.name} — review or confirm before cooking`);
        state.screen = "checkout";
        renderAll();
        return;
      }
    }
    state.screen = "discover";
    renderAll();
  });
}

function renderDiscoverScreen() {
  const ranked = rankMeals({
    restaurants: state.restaurants,
    userProfile: state.userProfile,
    budget: state.budget,
    diet: state.diet,
    mood: state.mood
  });

  const aiTabHtml = ranked.slice(0, 6).map((c, idx) => `
    <div class="meal-card ${idx === 0 ? "recommended" : ""}">
      <div class="meal-top">
        <div class="meal-emoji" style="background:${c.restaurant.accent}18">${c.restaurant.emoji}</div>
        <div class="meal-info">
          <div class="meal-meta-row">
            ${formatDietDot(c.item.diet)}
            ${idx === 0 ? `<span class="reason-chip orange">✨ Best AI Match</span>` : ""}
            <span class="reason-chip gray">${c.restaurant.distanceKm} km · ${c.item.prepMins}m prep</span>
          </div>
          <div class="meal-name">${c.item.name}</div>
          <div class="meal-rest">${c.restaurant.name} · ★ ${c.restaurant.rating} · ${c.item.proteinGrams}g protein</div>
        </div>
      </div>
      <div class="meal-desc">${c.item.description}</div>
      <div class="reason-row">
        ${c.reasons.map((r) => `<span class="reason-chip">${r}</span>`).join("")}
      </div>
      <div class="meal-bottom">
        <div>
          <span class="meal-price">₹${c.item.price}</span>
          ${c.withinBudget ? `<span class="card-sub" style="color:var(--mint-dark);font-weight:700;"> · in budget</span>` : `<span class="card-sub" style="color:var(--danger);"> · +₹${c.item.price - state.budget} over</span>`}
        </div>
        <button class="btn-primary btn-sm ${state.cart.some(e => e.item.id === c.item.id) ? "btn-in-cart" : ""}" data-pick-rest="${c.restaurant.id}" data-pick-item="${c.item.id}">
          ${state.cart.some(e => e.item.id === c.item.id) ? "✓ Added — Remove" : "Add to Order +"}
        </button>
      </div>
    </div>
  `).join("") || `<div class="card"><div class="card-sub">No meals match this filter. Try increasing budget or switching to All meals.</div></div>`;

  const restTabHtml = state.restaurants.map((r) => `
    <div class="rest-card ${r.eligible ? "" : "ineligible"}">
      <div class="meal-top">
        <div class="meal-emoji" style="background:${r.accent}18">${r.emoji}</div>
        <div class="meal-info">
          <div class="meal-meta-row">
            <span class="reason-chip ${r.eligible ? "" : "gray"}">${r.distanceKm} km ${r.eligible ? "· ≤1 km ✓" : "· Outside"}</span>
            <span class="reason-chip orange">${r.tag}</span>
          </div>
          <div class="meal-name">${r.name}</div>
          <div class="meal-rest">${r.cuisine} · ★ ${r.rating} · ${r.avgPrepMins}m avg prep</div>
        </div>
      </div>
      ${r.eligible
        ? `<div class="card-sub" style="margin-top:8px;">${r.menu.length} travel-safe items ready for ${CAMPUS_CONFIG.lunchWindow.prepStartTime} synchronized prep.</div>
           <div style="margin-top:8px;display:flex;justify-content:flex-end;">
             <button class="btn-ghost btn-sm" data-rest-quick="${r.id}">Pick top item →</button>
           </div>`
        : `<div class="notice-box amber" style="margin-top:8px;">${r.ineligibleReason}. Excluded from BreakBox to keep food warm & punctual.</div>`
      }
    </div>
  `).join("");

  elScreen.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
      <div>
        <div style="font-size:15px;font-weight:800;">Picks for ${state.userProfile.name}</div>
        <div class="card-sub">Budget ≤ ₹${state.budget} · ${state.diet === "all" ? "All diets" : state.diet} · Ranked warm & close</div>
      </div>
      <button class="btn-ghost btn-sm" id="btnBackSetup">Edit</button>
    </div>

    <div class="seg-tabs">
      <button class="seg-tab ${state.discoverTab === "ai" ? "active" : ""}" data-dtab="ai">✨ AI Ranked (${ranked.length})</button>
      <button class="seg-tab ${state.discoverTab === "restaurants" ? "active" : ""}" data-dtab="restaurants">1 km Cluster (${state.restaurants.length})</button>
    </div>

    ${state.discoverTab === "ai" ? aiTabHtml : restTabHtml}
  `;

  elFooter.classList.remove("hidden");
  elFooter.innerHTML = state.cart.length > 0
    ? `<button class="btn-primary" id="btnGoCheckout">Review Order (${state.cart.length} item${state.cart.length > 1 ? "s" : ""} · ₹${cartTotal()}) →</button>`
    : `<div class="card-sub" style="text-align:center;padding:4px 0;">Add items to your order above</div>`;

  elScreen.querySelector("#btnBackSetup").addEventListener("click", () => {
    state.screen = "setup";
    renderAll();
  });
  elScreen.querySelectorAll("[data-dtab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.discoverTab = btn.dataset.dtab;
      renderAll();
    });
  });
  elScreen.querySelectorAll("[data-pick-item]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const rest = state.restaurants.find((r) => r.id === btn.dataset.pickRest);
      const item = rest?.menu.find((m) => m.id === btn.dataset.pickItem);
      if (!rest || !item) return;
      toggleCartItem(rest, item);
      state.aiPick = ranked.find((c) => c.item.id === item.id) || null;
      if (state.cart.length > 0) await mcpAdapter.getMenu(state.cart[0].restaurant.id);
      renderAll();
    });
  });
  elScreen.querySelectorAll("[data-rest-quick]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const rest = state.restaurants.find((r) => r.id === btn.dataset.restQuick);
      if (!rest) return;
      toggleCartItem(rest, rest.menu[0]);
      await mcpAdapter.getMenu(rest.id);
      renderAll();
    });
  });
  const btnGoCheckout = elFooter.querySelector("#btnGoCheckout");
  if (btnGoCheckout) {
    btnGoCheckout.addEventListener("click", () => {
      if (state.cart.length === 0) return;
      state.screen = "checkout";
      renderAll();
    });
  }
}

function renderCheckoutScreen() {
  ensureSelectedMeal();
  const total = cartTotal();
  const upfrontTotal = total + CAMPUS_CONFIG.fullDeliveryFee;
  const preview = computeFeeSettlement({ batchMode: state.batchMode, batchSize: state.simulatedBatchSize });

  const cartItemsHtml = state.cart.map((e) => `
    <div class="card" style="margin-bottom:8px;">
      <div class="meal-top">
        <div class="meal-emoji" style="background:${e.restaurant.accent}18">${e.restaurant.emoji}</div>
        <div class="meal-info">
          <div class="meal-meta-row">
            ${formatDietDot(e.item.diet)}
            <span class="reason-chip gray">${e.restaurant.distanceKm} km · ${e.item.prepMins}m prep</span>
          </div>
          <div class="meal-name">${e.item.name}</div>
          <div class="meal-rest">${e.restaurant.name} · ₹${e.item.price}</div>
        </div>
        <button class="btn-ghost btn-sm" style="flex-shrink:0;" data-remove-id="${e.item.id}">✕</button>
      </div>
    </div>
  `).join("");

  elScreen.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
      <div style="font-size:15px;font-weight:800;">Review Pre-order</div>
      <button class="btn-ghost btn-sm" id="btnChangeMeal">Add / Change</button>
    </div>

    ${state.autoDecide && state.aiPick ? `
      <div class="card ai-card" style="padding:10px 12px;">
        <div class="card-title" style="margin-bottom:3px;">
          <span>✨ AI selected this for you</span>
          <button class="btn-ghost btn-sm" id="btnSwapAi">Swap top pick</button>
        </div>
        <div class="card-sub">${state.aiPick.reasons.join(" · ")}. You keep final control at the 10:50 AM confirmation pop-up.</div>
      </div>
    ` : ""}

    ${cartItemsHtml}

    <div class="card">
      <div class="card-title"><span>Delivery preference</span></div>
      <div class="option-card ${state.batchMode === "batch" ? "selected" : ""}" data-bmode="batch">
        <div class="option-head">
          <div class="option-title"><span class="radio-circle"></span> Batch & Save</div>
          <span class="reason-chip">Save up to ₹20</span>
        </div>
      <div class="card-sub">
          Matched invisibly behind the scenes (≤1 km cluster, max 4 orders/rider). Pay ₹35 now — auto-refunded at 10:50 AM if batched. Single orders still go through.
        </div>
      </div>

      <div class="option-card ${state.batchMode === "solo" ? "selected" : ""}" data-bmode="solo">
        <div class="option-head">
          <div class="option-title"><span class="radio-circle"></span> Direct (Solo)</div>
          <span class="reason-chip gray">₹35 flat</span>
        </div>
        <div class="card-sub">Dedicated rider dispatch straight to ${CAMPUS_CONFIG.pickupPoint}. No batching.</div>
      </div>
    </div>

    <div class="card">
      <div class="card-title"><span>Payment Summary (Option B)</span></div>
      ${state.cart.map(e => `<div class="bill-row"><span>${e.item.name.slice(0, 30)}</span><span>₹${e.item.price}</span></div>`).join("")}
      ${state.cart.length > 1 ? `<div class="bill-row" style="border-top:1px dashed var(--line);margin-top:3px;padding-top:5px;font-weight:700;"><span>Items subtotal (${state.cart.length})</span><span>₹${total}</span></div>` : ""}
      <div class="bill-row"><span>Delivery fee (charged upfront)</span><span>₹${CAMPUS_CONFIG.fullDeliveryFee}</span></div>
      <div class="bill-row total"><span>Pay now (Prepaid UPI)</span><span>₹${upfrontTotal}</span></div>
      ${state.batchMode === "batch" ? `
        <div class="bill-row refund" style="margin-top:4px;">
          <span>Est. auto-refund at 10:50 AM (${preview.effectiveBatchSize}/4 demo)</span>
          <span>− ₹${preview.refundAmount}</span>
        </div>
        <div class="notice-box" style="margin-top:8px;">
          ✓ Matching happens automatically — use the <strong>Demo Controls</strong> tab on the right to simulate different batch sizes and see the refund change.
        </div>
      ` : `
        <div class="notice-box" style="margin-top:8px;background:var(--swiggy-soft);border-color:rgba(252,128,25,0.25);color:var(--swiggy-dark);">
          Dedicated rider dispatched directly to ${CAMPUS_CONFIG.pickupPoint} at ₹35 flat. No batching.
        </div>
      `}
      <div class="notice-box" style="margin-top:8px;">
        <strong>No surprise cooking:</strong> At <strong>${CAMPUS_CONFIG.lunchWindow.confirmPopupTime}</strong> you'll get a <strong>Confirm / Edit / Cancel</strong> pop-up. If you're in class and miss it, it auto-confirms so you don't miss lunch.
      </div>
    </div>
  `;

  elFooter.classList.remove("hidden");
  elFooter.innerHTML = `
    <button class="btn-primary" id="btnPlaceOrder">
      Pre-order & Pay ₹${upfrontTotal} (Prepaid) →
    </button>
  `;

  elScreen.querySelector("#btnChangeMeal").addEventListener("click", () => {
    state.screen = "discover";
    renderAll();
  });
  const btnSwapAi = elScreen.querySelector("#btnSwapAi");
  if (btnSwapAi) {
    btnSwapAi.addEventListener("click", () => {
      const ranked = rankMeals({
        restaurants: state.restaurants,
        userProfile: state.userProfile,
        budget: state.budget,
        diet: state.diet,
        mood: state.mood
      });
      const currentIdx = ranked.findIndex((c) => c.item.id === state.selectedItem.id);
      const next = ranked[(currentIdx + 1) % ranked.length];
      if (next) {
        state.aiPick = next;
        state.cart = [{ restaurant: next.restaurant, item: next.item }];
        state.selectedRestaurant = next.restaurant;
        state.selectedItem = next.item;
        showToast(`AI swapped to ${next.item.name}`);
        renderAll();
      }
    });
  }
  elScreen.querySelectorAll("[data-remove-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.cart = state.cart.filter(e => e.item.id !== btn.dataset.removeId);
      if (state.cart.length === 0) { state.screen = "discover"; }
      else { state.selectedRestaurant = state.cart[0].restaurant; state.selectedItem = state.cart[0].item; }
      renderAll();
    });
  });
  elScreen.querySelectorAll("[data-bmode]").forEach((card) => {
    card.addEventListener("click", () => {
      state.batchMode = card.dataset.bmode;
      renderAll();
    });
  });
  elFooter.querySelector("#btnPlaceOrder").addEventListener("click", async () => {
    state.orderPlaced = true;
    state.autoConfirmedByTimer = false;
    state.trackingStage = 0;
    await mcpAdapter.finalizeBatchPlan({
      order: cartItemNames(),
      batchMode: state.batchMode,
      targetBatchSize: state.simulatedBatchSize
    });
    state.screen = "scheduled";
    renderAll();
    showToast("Pre-order scheduled! Trigger 10:50 AM pop-up when ready.");
  });
}

function renderScheduledScreen() {
  ensureSelectedMeal();
  const item = state.selectedItem;
  const rest = state.selectedRestaurant;
  const settlement = computeFeeSettlement({
    batchMode: state.batchMode,
    batchSize: state.simulatedBatchSize
  });

  elScreen.innerHTML = `
    <div class="card" style="background:linear-gradient(135deg,#FFF6EE,#FFFFFF);border-color:rgba(252,128,25,0.32);">
      <div class="meal-meta-row" style="margin-bottom:5px;">
        <span class="reason-chip orange">PRE-ORDER SCHEDULED</span>
        <span class="reason-chip gray">${state.orderCode}</span>
      </div>
      <div style="font-size:16px;font-weight:800;margin-bottom:3px;">${state.cart.map(e => e.item.name).join(", ")}</div>
      <div class="card-sub">${state.cart[0]?.restaurant.name}${state.cart.length > 1 ? ` +${state.cart.length - 1} more` : ""} · ${state.batchMode === "batch" ? "Batch & Save enabled" : "Direct Solo"} · Paid ₹${cartTotal() + CAMPUS_CONFIG.fullDeliveryFee}</div>
    </div>

    <div class="card">
      <div class="card-title"><span>What happens next</span></div>
      <div class="timeline">
        <div class="tl-item done">
          <div class="tl-dot"></div>
          <div>
            <div class="tl-title">Pre-order paid (₹${cartTotal() + 35})</div>
            <div class="tl-desc">9:50 AM · Locked slot: ${CAMPUS_CONFIG.lunchWindow.label}</div>
          </div>
        </div>
        <div class="tl-item active">
          <div class="tl-dot"></div>
          <div>
            <div class="tl-title">${CAMPUS_CONFIG.lunchWindow.confirmPopupTime} · Confirm / Edit / Cancel pop-up</div>
            <div class="tl-desc">
              ${state.batchMode === "batch"
                ? `Final batch locks (${settlement.effectiveBatchSize}/4 in demo → ₹${settlement.refundAmount} refund).`
                : "Direct solo dispatch confirmed right before cooking."}
            </div>
          </div>
        </div>
        <div class="tl-item">
          <div class="tl-dot"></div>
          <div>
            <div class="tl-title">${CAMPUS_CONFIG.lunchWindow.prepStartTime} · Kitchen starts prep</div>
            <div class="tl-desc">Synchronized off-peak batch prep in ≤1 km zone</div>
          </div>
        </div>
        <div class="tl-item">
          <div class="tl-dot"></div>
          <div>
            <div class="tl-title">${CAMPUS_CONFIG.lunchWindow.arrivalTarget} · Central Guard Desk drop</div>
            <div class="tl-desc">Prepaid bag labeled with ${state.orderCode} — zero waiting</div>
          </div>
        </div>
      </div>
    </div>

    <div class="notice-box amber">
      <strong>Demo action:</strong> Tap below to simulate the <strong>10:50 AM pre-prep pop-up</strong> appearing on the student's phone before cooking starts.
    </div>
  `;

  elFooter.classList.remove("hidden");
  elFooter.innerHTML = `
    <button class="btn-primary" id="btnTriggerPopup">🔔 Simulate 10:50 AM Confirm Pop-up</button>
  `;

  elFooter.querySelector("#btnTriggerPopup").addEventListener("click", () => {
    openConfirmModal();
  });
}

function openConfirmModal() {
  stopConfirmTimer();
  state.confirmModalOpen = true;
  state.confirmCountdown = 18;
  renderAll();
  state.confirmTimerId = setInterval(() => {
    state.confirmCountdown -= 1;
    if (state.confirmCountdown <= 0) {
      confirmOrderNow(true);
    } else {
      const el = elModal.querySelector("#countdownText");
      if (el) el.textContent = `00:${String(state.confirmCountdown).padStart(2, "0")}`;
    }
  }, 1000);
}

async function confirmOrderNow(byAutoTimer = false) {
  stopConfirmTimer();
  state.confirmModalOpen = false;
  state.autoConfirmedByTimer = byAutoTimer;
  state.trackingStage = 0;
  await mcpAdapter.finalizeBatchPlan({
    order: cartItemNames(),
    batchMode: state.batchMode,
    targetBatchSize: state.simulatedBatchSize
  });
  state.screen = "tracking";
  renderAll();
  const s = computeFeeSettlement({ batchMode: state.batchMode, batchSize: state.simulatedBatchSize });
  if (byAutoTimer) {
    showToast(`No response — auto-confirmed! ${s.refundAmount > 0 ? `₹${s.refundAmount} auto-refunded.` : ""}`);
  } else {
    showToast(s.refundAmount > 0 ? `Confirmed! ₹${s.refundAmount} auto-refunded to UPI/Swiggy Money.` : "Confirmed! Kitchen started preparing.");
  }
}

function renderModal() {
  if (!state.confirmModalOpen) {
    elModal.classList.add("hidden");
    elModal.innerHTML = "";
    return;
  }
  ensureSelectedMeal();
  const settlement = computeFeeSettlement({
    batchMode: state.batchMode,
    batchSize: state.simulatedBatchSize
  });

  elModal.classList.remove("hidden");
  elModal.innerHTML = `
    <div class="modal-sheet">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
        <span class="reason-chip orange">10:50 AM · BEFORE COOKING</span>
        <span class="countdown-pill">⏱ <span id="countdownText">00:${String(state.confirmCountdown).padStart(2, "0")}</span></span>
      </div>
      <div style="font-size:17px;font-weight:800;letter-spacing:-0.02em;margin-bottom:5px;">
        Ready to start your lunch?
      </div>
      <p class="card-sub" style="margin-bottom:10px;">
        <strong>${state.cart[0]?.restaurant.name || "Kitchen"}</strong> starts cooking <strong>${state.cart.map(e => e.item.name).join(", ")}</strong> at 11:00 AM. If you miss this pop-up, it <strong>auto-confirms</strong> so you don't miss lunch.
      </p>

      <div class="notice-box" style="margin-bottom:12px;">
        ${state.batchMode === "batch"
          ? settlement.refundAmount > 0
            ? `🎉 <strong>Batch finalized: ${settlement.effectiveBatchSize}/4 orders (≤1 km)!</strong> Delivery fee dropped ₹35 → <strong>₹${settlement.finalFee}</strong>. <strong>₹${settlement.refundAmount} auto-refunds</strong> instantly.`
            : `Only 1 order in this 1 km window right now — your solo order still goes through at the upfront ₹35 fee.`
          : `Direct Solo dispatch ready at ₹35 flat fee.`}
      </div>

      <div style="display:flex;flex-direction:column;gap:7px;">
        <button class="btn-primary" id="modalConfirm">Confirm & Start Cooking</button>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
          <button class="btn-ghost" id="modalEdit">Edit Order</button>
          <button class="btn-danger-outline" id="modalCancel">Cancel · Full Refund</button>
        </div>
        <button class="btn-ghost" style="border-style:dashed;font-size:11px;" id="modalExpire">Simulate missed pop-up (auto-confirm)</button>
      </div>
    </div>
  `;

  elModal.querySelector("#modalConfirm").addEventListener("click", () => confirmOrderNow(false));
  elModal.querySelector("#modalExpire").addEventListener("click", () => confirmOrderNow(true));
  elModal.querySelector("#modalEdit").addEventListener("click", () => {
    stopConfirmTimer();
    state.confirmModalOpen = false;
    state.screen = "discover";
    renderAll();
    showToast("Edit mode — pick a different meal before 11:00 AM");
  });
  elModal.querySelector("#modalCancel").addEventListener("click", () => {
    stopConfirmTimer();
    state.confirmModalOpen = false;
    state.screen = "cancelled";
    renderAll();
  });
}

function renderTrackingScreen() {
  ensureSelectedMeal();
  const settlement = computeFeeSettlement({
    batchMode: state.batchMode,
    batchSize: state.simulatedBatchSize
  });
  const stageLabels = [
    { title: "Kitchen preparing order", desc: "11:00 AM · Synchronized batch ticket in ≤1 km zone" },
    { title: `Rider picked up (${settlement.effectiveBatchSize}/4 bags)`, desc: "11:25 AM · Insulated batch bag en route to campus" },
    { title: "Dropped at Central Guard Desk", desc: "11:38 AM · Photo proof uploaded · Ready for pickup!" }
  ];

  elScreen.innerHTML = `
    <div class="pickup-pass">
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <span style="font-size:10.5px;font-weight:700;opacity:0.75;letter-spacing:0.06em;">PREPAID PICKUP PASS</span>
        <span class="tag-swatch"><span class="swatch-dot" style="background:#FC8019;"></span>Orange Slot Tag</span>
      </div>
      <div class="pass-code">${state.orderCode}</div>
      <div style="font-size:12px;opacity:0.9;">
        <strong>${state.userProfile.name}</strong> · ${state.cart.map(e => e.item.name).join(", ")}
      </div>
      <div style="font-size:11px;opacity:0.72;margin-top:4px;">
        📍 ${CAMPUS_CONFIG.pickupPoint} · Window ${CAMPUS_CONFIG.lunchWindow.handoffWindow}
      </div>
    </div>

    ${state.autoConfirmedByTimer ? `
      <div class="notice-box amber" style="margin-bottom:10px;">
        Auto-confirmed because the 10:50 AM pop-up timed out—your lunch is on the way!
      </div>
    ` : ""}

    <div class="card" style="background:${settlement.refundAmount > 0 ? "var(--mint-soft)" : "#fff"};border-color:${settlement.refundAmount > 0 ? "rgba(27,166,114,0.35)" : "var(--line)"};">
      <div class="card-title" style="margin-bottom:3px;color:${settlement.refundAmount > 0 ? "var(--mint-dark)" : "var(--ink)"};">
        <span>${settlement.refundAmount > 0 ? `₹${settlement.refundAmount} Auto-Refunded` : "Fee Settled"}</span>
        <span class="reason-chip">${settlement.tierLabel}</span>
      </div>
      <div class="card-sub" style="color:${settlement.refundAmount > 0 ? "var(--mint-dark)" : "var(--muted)"};">
        Paid upfront: ₹35 → Final fee: <strong>₹${settlement.finalFee}</strong>
        ${settlement.refundAmount > 0 ? ` (₹${settlement.refundAmount} back via UPI / Swiggy Money)` : " (solo run fulfilled as promised)"}
      </div>
    </div>

    <div class="card">
      <div class="card-title"><span>Live Run Status</span></div>
      <div class="timeline">
        ${stageLabels.map((st, idx) => `
          <div class="tl-item ${idx < state.trackingStage ? "done" : idx === state.trackingStage ? "active" : ""}">
            <div class="tl-dot"></div>
            <div>
              <div class="tl-title">${st.title}</div>
              <div class="tl-desc">${st.desc}</div>
            </div>
          </div>
        `).join("")}
      </div>
    </div>

    ${state.trackingStage === 2 ? `
      <div class="notice-box">
        <strong>Bag ready at Guard Desk!</strong> Show code <strong>${state.orderCode}</strong> (Orange tag) to the security guard — no OTP wait, no cash.
      </div>
    ` : ""}
  `;

  elFooter.classList.remove("hidden");
  if (state.trackingStage < 2) {
    elFooter.innerHTML = `
      <button class="btn-primary" id="btnAdvanceStage">
        ${state.trackingStage === 0 ? "Advance → Rider Picked Up" : "Advance → Dropped at Guard Desk"}
      </button>
    `;
    elFooter.querySelector("#btnAdvanceStage").addEventListener("click", () => {
      state.trackingStage += 1;
      renderAll();
      if (state.trackingStage === 2) showToast("Dropped at Guard Desk with photo proof!");
    });
  } else {
    elFooter.innerHTML = `
      <button class="btn-mint" id="btnCollect">✓ Mark Order Collected</button>
    `;
    elFooter.querySelector("#btnCollect").addEventListener("click", () => {
      state.screen = "collected";
      renderAll();
    });
  }
}

function renderCollectedScreen() {
  const settlement = computeFeeSettlement({
    batchMode: state.batchMode,
    batchSize: state.simulatedBatchSize
  });
  elScreen.innerHTML = `
    <div class="card" style="text-align:center;padding:24px 16px;background:linear-gradient(180deg,#E9F8F2 0%,#FFFFFF 65%);border-color:rgba(27,166,114,0.3);">
      <div style="width:54px;height:54px;border-radius:50%;background:var(--mint);color:#fff;display:grid;place-items:center;font-size:28px;margin:0 auto 12px;">✓</div>
      <div style="font-size:19px;font-weight:800;margin-bottom:5px;">Lunch Collected!</div>
      <div class="card-sub" style="margin-bottom:14px;">
        Picked up <strong>${state.orderCode}</strong> at ${CAMPUS_CONFIG.pickupPoint} with zero delivery wait.
      </div>
      <div class="hero-metrics" style="margin-top:0;">
        <div class="hero-metric" style="background:#fff;border:1px solid var(--line);">
          <strong style="color:var(--mint-dark);">~28 min</strong>
          <span style="color:var(--muted);">Time saved*</span>
        </div>
        <div class="hero-metric" style="background:#fff;border:1px solid var(--line);">
          <strong style="color:var(--swiggy-dark);">₹${settlement.refundAmount}</strong>
          <span style="color:var(--muted);">Auto-refunded</span>
        </div>
        <div class="hero-metric" style="background:#fff;border:1px solid var(--line);">
          <strong style="color:var(--ink);">${settlement.effectiveBatchSize}/4</strong>
          <span style="color:var(--muted);">Orders batched</span>
        </div>
      </div>
      <div class="card-sub" style="margin-top:12px;font-size:10.5px;">*Illustrative prototype estimate — replace with real campus time-saved delta from your interviews.</div>
    </div>

    <div class="card ai-card">
      <div class="card-title"><span>✨ Repeat with BreakBox tomorrow?</span></div>
      <div class="card-sub" style="margin-bottom:10px;">Enable AI auto-pick under ₹${state.budget} for the ${CAMPUS_CONFIG.lunchWindow.label} window. You'll still get the 10:50 AM confirm pop-up.</div>
      <button class="btn-primary btn-sm" style="width:100%;" id="btnRestartDemo">Start Another Demo Run</button>
    </div>
  `;
  elFooter.classList.add("hidden");
  elScreen.querySelector("#btnRestartDemo").addEventListener("click", resetDemo);
}

function renderCancelledScreen() {
  elScreen.innerHTML = `
    <div class="card" style="text-align:center;padding:26px 16px;">
      <div style="font-size:36px;margin-bottom:8px;">↩️</div>
      <div style="font-size:17px;font-weight:800;margin-bottom:6px;">Order Cancelled Before Cooking</div>
      <div class="card-sub" style="margin-bottom:14px;">
        Zero food wasted. Full refund of <strong>₹${cartTotal() + 35}</strong> initiated to your original payment method.
      </div>
      <button class="btn-primary" id="btnBackToOrder">Browse Meals Again</button>
    </div>
  `;
  elFooter.classList.add("hidden");
  elScreen.querySelector("#btnBackToOrder").addEventListener("click", () => {
    state.screen = "discover";
    renderAll();
  });
}

function resetDemo() {
  stopConfirmTimer();
  state.screen = "setup";
  state.discoverTab = "ai";
  state.confirmModalOpen = false;
  state.orderPlaced = false;
  state.trackingStage = 0;
  state.autoConfirmedByTimer = false;
  state.batchMode = "batch";
  state.simulatedBatchSize = 4;
  state.cart = [];
  state.selectedRestaurant = null;
  state.selectedItem = null;
  renderAll();
  showToast("Demo reset to start");
}

function renderConsole() {
  document.querySelectorAll(".ctab").forEach((t) => {
    t.classList.toggle("active", t.dataset.tab === state.consoleTab);
  });

  ensureSelectedMeal();
  const effectiveN = state.batchMode === "batch" ? state.simulatedBatchSize : 1;
  const manifest = buildRiderManifest({
    studentOrder: {
      orderCode: state.orderCode,
      studentName: state.userProfile.name,
      restaurant: state.selectedRestaurant,
      item: state.selectedItem
    },
    batchMode: state.batchMode,
    batchSize: effectiveN
  });
  const ue = computeUnitEconomics(effectiveN);

  if (state.consoleTab === "controls") {
    elConsoleBody.innerHTML = `
      <div class="section-label">Jump to Journey Step</div>
      <div class="btn-grid">
        ${STEPS.map((s) => `<button class="btn-ghost ${state.screen === s.id ? "active" : ""}" style="${state.screen === s.id ? "border-color:var(--swiggy);color:var(--swiggy-dark);background:var(--swiggy-soft);" : ""}" data-jump="${s.id}">${s.label}</button>`).join("")}
      </div>

      <div class="section-label">Simulate Batch Size (Option B Refund & Unit Economics)</div>
      <div class="batch-sim-grid">
        ${[1, 2, 3, 4].map((n) => {
          const t = CAMPUS_CONFIG.feeLadder[n];
          return `
            <button class="batch-pill ${state.simulatedBatchSize === n ? "active" : ""}" data-sim-n="${n}">
              <strong>${n}/4</strong>
              <span>Fee ₹${t.finalFee} · Ref ₹${t.refund}</span>
            </button>
          `;
        }).join("")}
      </div>

      <div class="kpi-grid">
        <div class="kpi-box">
          <div class="k-label">Student Fee</div>
          <div class="k-val">₹${ue.studentFee}</div>
          <div class="k-sub">${ue.refund > 0 ? `₹${ue.refund} refunded` : "Solo run (guaranteed)"}</div>
        </div>
        <div class="kpi-box">
          <div class="k-label">Rider Payout / Run</div>
          <div class="k-val">₹${ue.riderTotal}</div>
          <div class="k-sub">₹${ue.riderPerOrder} / order</div>
        </div>
        <div class="kpi-box">
          <div class="k-label">Net CM / Order*</div>
          <div class="k-val">+₹${ue.netCm}</div>
          <div class="k-sub">After rider, ops & PG</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px;">
        <button class="btn-primary btn-sm" style="width:100%;" id="consoleTriggerModal">🔔 Trigger 10:50 AM Pop-up</button>
        <button class="btn-ghost btn-sm" style="width:100%;" id="consoleReset">↺ Reset Demo Flow</button>
      </div>

      <div class="section-label">Suggested 90-Second Video Walkthrough</div>
      <ol class="script-list">
        <li><span class="script-num">1</span><span><strong>Problem & AI Setup:</strong> Toggle <em>AI “Decide for me”</em> with budget ₹160 to show instant warm, personalized lunch selection for the fixed 11:30 AM–2:00 PM window.</span></li>
        <li><span class="script-num">2</span><span><strong>1 km Rule:</strong> Open <em>1 km Cluster</em> tab to show 4 eligible kitchens vs 1 dimmed 1.6 km restaurant excluded for food temperature.</span></li>
        <li><span class="script-num">3</span><span><strong>Invisible Batching & Option B:</strong> Checkout shows <em>Batch & Save</em> (pay ₹35 upfront, auto-refund later) vs <em>Direct Solo</em>.</span></li>
        <li><span class="script-num">4</span><span><strong>Pre-prep Control:</strong> Trigger the <em>10:50 AM pop-up</em>—change batch slider 1→4 to show dynamic refund + <em>Confirm / Edit / Cancel</em> (with auto-confirm safety).</span></li>
        <li><span class="script-num">5</span><span><strong>Guard Handoff & Ops Lens:</strong> Advance to <em>Guard Desk Drop</em>, show Pickup Pass <strong>${state.orderCode}</strong>, and switch to <em>Rider Manifest</em> + <em>MCP Adapter</em> tabs.</span></li>
      </ol>
    `;

    elConsoleBody.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopConfirmTimer();
        state.confirmModalOpen = false;
        state.screen = btn.dataset.jump;
        renderAll();
      });
    });
    elConsoleBody.querySelectorAll("[data-sim-n]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.simulatedBatchSize = Number(btn.dataset.simN);
        state.batchMode = "batch";
        await mcpAdapter.finalizeBatchPlan({
          order: cartItemNames(),
          batchMode: "batch",
          targetBatchSize: state.simulatedBatchSize
        });
        renderAll();
      });
    });
    elConsoleBody.querySelector("#consoleTriggerModal").addEventListener("click", () => {
      state.screen = "scheduled";
      openConfirmModal();
    });
    elConsoleBody.querySelector("#consoleReset").addEventListener("click", resetDemo);
    return;
  }

  if (state.consoleTab === "restaurant") {
    elConsoleBody.innerHTML = `
      <div class="section-label">10:50 AM Synchronized Kitchen Ticket</div>
      <p class="card-sub" style="margin-bottom:12px;">
        Partner kitchens inside the <strong>1 km campus cluster</strong> receive confirmed prepaid tickets <strong>before peak lunch surge</strong>—zero uncertain demand, travel-safe menu items only.
      </p>
      <table class="mini-table">
        <thead>
          <tr><th>Order</th><th>Kitchen (Dist.)</th><th>Meal (Travel-safe)</th><th>Prep Slot</th><th>Tag</th></tr>
        </thead>
        <tbody>
          ${manifest.orders.map((o) => `
            <tr class="${o.isUser ? "highlight" : ""}">
              <td><strong>${o.orderCode}</strong></td>
              <td>${o.restaurantName} (${o.distanceKm} km)</td>
              <td>${o.itemName}</td>
              <td>11:00–11:18 AM</td>
              <td><span class="swatch-dot" style="display:inline-block;background:${o.tagColor};margin-right:4px;"></span>${o.isUser ? "Orange" : "Slot A"}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
      <div class="notice-box" style="margin-top:14px;">
        <strong>Why restaurants say yes:</strong> Predictable off-peak prep volume, zero COD rejections, and faster rider pickup without counter crowding.
      </div>
    `;
    return;
  }

  if (state.consoleTab === "rider") {
    const slots = [0, 1, 2, 3].map((i) => {
      const o = manifest.orders[i];
      if (!o) {
        return `<div class="bag-slot">Slot ${i + 1}/4<br />Open capacity</div>`;
      }
      return `
        <div class="bag-slot filled ${o.isUser ? "user" : ""}">
          <div><strong>${o.orderCode}</strong> · ${o.distanceKm} km</div>
          <div style="font-size:10.5px;color:var(--ink-2);">${o.restaurantName}</div>
          <div style="font-size:10px;color:var(--muted);">${o.studentName}</div>
        </div>
      `;
    }).join("");

    elConsoleBody.innerHTML = `
      <div class="section-label">Insulated Bag Capacity (${manifest.totalOrders}/${manifest.maxOrders} Max Cap)</div>
      <div class="slot-grid">${slots}</div>

      <div class="kpi-grid">
        <div class="kpi-box">
          <div class="k-label">Rider Earnings (1 run)</div>
          <div class="k-val">₹${manifest.riderEarnings}</div>
          <div class="k-sub">vs ₹48 single peak order</div>
        </div>
        <div class="kpi-box">
          <div class="k-label">Pickups (≤1 km)</div>
          <div class="k-val">${manifest.uniqueRestaurants.length}</div>
          <div class="k-sub">Same campus zone</div>
        </div>
        <div class="kpi-box">
          <div class="k-label">Drop Wait Time</div>
          <div class="k-val">~1 min</div>
          <div class="k-sub">Prepaid guard desk</div>
        </div>
      </div>

      <div class="section-label">BreakBox Unit Economics (Assumed ₹150 AOV · 20% Comm)</div>
      <table class="mini-table">
        <thead>
          <tr><th>Orders/Run</th><th>Student Fee</th><th>Rider/Ord</th><th>Ops+PG</th><th>Net CM/Ord*</th></tr>
        </thead>
        <tbody>
          ${[1, 2, 3, 4].map((n) => {
            const row = computeUnitEconomics(n);
            return `
              <tr class="${n === effectiveN ? "highlight" : ""}">
                <td><strong>${n}/4</strong></td>
                <td>₹${row.studentFee} ${row.refund > 0 ? `(−₹${row.refund})` : ""}</td>
                <td>₹${row.riderPerOrder}</td>
                <td>₹${row.opsPerOrder + row.pgSupportPerOrder}</td>
                <td style="color:var(--mint-dark);font-weight:800;">+₹${row.netCm}</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
      <p class="card-sub" style="margin-top:8px;font-size:10.5px;">*Illustrative pilot assumptions (compare vs ~₹12 net CM on a normal ₹48-payout peak order). Pilot tracks actual rider ₹/hr & AOV.</p>
    `;
    return;
  }

  // MCP Adapter Tab
  const status = mcpAdapter.getStatus();
  elConsoleBody.innerHTML = `
    <div class="section-label">Swiggy MCP Adapter Configuration</div>
    <p class="card-sub" style="margin-bottom:10px;">
      This prototype routes restaurant, menu, profile, and batch calls through <code>prototype/mcp-adapter.js</code>. Right now it runs on a realistic local 1 km campus dataset—plug in a live Swiggy MCP proxy endpoint anytime without changing UI code.
    </p>
    <div class="input-row">
      <input class="text-input" id="mcpEndpointInput" placeholder="Optional: https://your-mcp-proxy.example/invoke" value="${status.endpoint}" />
      <button class="btn-primary btn-sm" id="btnSaveMcp">Apply</button>
    </div>

    <div class="section-label">Live Adapter Call Log (${status.logs.length})</div>
    <div class="log-list">
      ${status.logs.length === 0
        ? `<div class="log-item"><div class="card-sub">Interact with the phone app to watch live adapter calls appear here.</div></div>`
        : status.logs.map((l) => `
          <div class="log-item">
            <div class="log-head">
              <span class="log-tool">${l.toolName}</span>
              <span style="color:var(--muted);font-size:10.5px;">${l.source} · ${l.latencyMs}ms · ${l.time}</span>
            </div>
            <div class="card-sub">${l.summary}</div>
          </div>
        `).join("")}
    </div>
  `;

  elConsoleBody.querySelector("#btnSaveMcp").addEventListener("click", () => {
    const val = elConsoleBody.querySelector("#mcpEndpointInput").value;
    mcpAdapter.setEndpoint(val);
    showToast(val.trim() ? "Endpoint set (falls back safely if unreachable)" : "Using local campus dataset");
  });
}

function renderAll() {
  elPhoneClock.textContent = getCurrentClockLabel();
  renderStepsBar();
  switch (state.screen) {
    case "setup": renderSetupScreen(); break;
    case "discover": renderDiscoverScreen(); break;
    case "checkout": renderCheckoutScreen(); break;
    case "scheduled": renderScheduledScreen(); break;
    case "tracking": renderTrackingScreen(); break;
    case "collected": renderCollectedScreen(); break;
    case "cancelled": renderCancelledScreen(); break;
    default: renderSetupScreen();
  }
  renderModal();
  renderConsole();
}

async function init() {
  document.querySelectorAll(".ctab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.consoleTab = btn.dataset.tab;
      renderConsole();
    });
  });

  mcpAdapter.subscribe((status) => {
    elMcpStatusText.textContent = status.mode === "live-mcp" ? "Live MCP (+ safe fallback)" : "Local Campus Dataset (MCP-ready)";
    if (state.consoleTab === "mcp") renderConsole();
  });

  state.restaurants = await mcpAdapter.searchRestaurants({ includeIneligible: true });
  await mcpAdapter.getUserTasteProfile();
  renderAll();
}

init();
