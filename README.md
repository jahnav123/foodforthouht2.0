# Swiggy BreakBox — Food for Thought 2.0

**Scheduled, batched, guard-desk campus lunch** — a Chrome side-panel prototype integrated with the live **Swiggy Food MCP** server, submitted for **Swiggy Food for Thought 2.0**.

> **Confidentiality:** This repository contains competition submission material. Do not publish, showcase, deploy publicly, or share outside the submission process without prior written approval from Swiggy.

---

## 1. Submission Overview

| Competition Requirement | How This Submission Addresses It |
|---|---|
| **Problem statement:** *What should Swiggy build next for India's college students?* | BreakBox converts the daily ~60-minute campus lunch window from chaotic on-demand peak delivery into a predictable, pre-ordered, batched experience. |
| **Clear link to Swiggy's core ecosystem** | Built on Swiggy Food's existing restaurant supply, delivery fleet, UPI/payments, tracking, and personalisation layer; scale pathways through Swiggy One Student and Dineout quick-pickup. |
| **Primary campus validation** | Interview-based insight capture documented in [`BUSINESS_CASE.md`](./BUSINESS_CASE.md) (replace placeholders with real campus notes before submission). |
| **Business case (70% weightage)** | Full problem framing, unit economics, stakeholder value, pilot plan, cost estimate, risks, and success metrics in [`BUSINESS_CASE.md`](./BUSINESS_CASE.md). |
| **Prototype demonstration (30% weightage)** | Functional Chrome extension prototype in [`extension/`](./extension/), backed by a live Swiggy MCP bridge in [`bridge/`](./bridge/). |
| **Swiggy MCP usage** | Live OAuth 2.1 + PKCE connection to `https://mcp.swiggy.com/food`; real `tools/list` and `tools/call` with a read-only Swiggy tab inspector and simulated BreakBox flow. |
| **Evaluation checklist & dates** | Tracked in [`REQUIREMENTS.md`](./REQUIREMENTS.md). |

---

## 2. The Idea: Swiggy BreakBox

**Campus insight.** Students typically have one fixed ~60-minute lunch break. On-demand ordering, cooking, delivery, and gate waiting consume much of that window, pushing them toward crowded canteens, compromises, or skipped meals. Swiggy already owns the restaurants, fleet, payments, tracking, and personalisation stack needed to serve this demand — the missing piece is timing and predictability, not supply.

**Proposed solution.** A pre-order lunch mode inside Swiggy Food built around one fixed campus window (`11:30 AM – 2:00 PM`):

1. **Fixed-window pre-order + pre-prep control:** A `10:50 AM` *Confirm / Edit / Cancel* pop-up before kitchens start cooking; auto-confirms if missed in class so students never lose lunch.
2. **Invisible Batch & Save (Option B):** Students choose *Batch & Save* or *Direct (Solo)*. Delivery is charged upfront at `₹35`; when 2–4 nearby orders batch, `₹11 / ₹17 / ₹20` is automatically refunded. Single orders still go through.
3. **Strict fulfilment discipline:** `≤ 1 km` restaurant radius per run and a `max 4 orders per rider` cap to protect temperature and punctuality; 100% prepaid.
4. **AI Meal Engine + zero-wait handoff:** Opt-in *"Decide for me"* ranks nearby travel-safe warm meals by taste history, budget, and diet. Meals are dropped at a central campus **Security Guard Desk** with labelled bags and photo proof — no gate OTP or cash wait.

**Stakeholder value.**
- **Students:** predictable lunch inside the break, up to 57% lower fee (`₹35 → ₹15`) when batched, zero decision fatigue, final pre-prep control.
- **Restaurant partners:** predictable off-peak tickets, travel-safe curated menu, prepaid orders with zero COD rejects.
- **Delivery partners:** `₹72` trip earnings at 4/4 (+50% vs `₹48` single peak order), ~1 min central drop, ≤1 km ring.
- **Swiggy Ops:** existing fleet/UPI rails, invisible batching logic, T−25 min backup reassignment, photo-proof SOP.

**Indicative unit economics (illustrative pilot assumptions, ₹150 AOV, 20% commission):**
Net contribution per order improves from `+₹12.0` (baseline 1:1 peak) to `+₹14.0` (solo) and `+₹18.0–₹19.0` (2–4 order batches), because the fee discount unlocks only when real batch density exists.

**Execution:** 4-week single-campus pilot (~₹28,000 estimated cost) → 3–5 campuses with staggered slots and live MCP → city campus playbook, evening snacks, and Dineout takeaway. Go/No-Go KPIs: ≥92% on-time drop, ≥2.8 avg orders/run, ≥30% W4 repeat rate, ≤₹24 rider cost/order, <2% bag mix-ups. Full assumptions, risks, and mitigations are in [`BUSINESS_CASE.md`](./BUSINESS_CASE.md).

---

## 3. Prototype Architecture

| Component | Path | Role |
|---|---|---|
| **Chrome side-panel extension (MV3)** | [`extension/`](./extension/) | BreakBox user experience alongside `swiggy.com`: budget/AI pick, multi-item cart, checkout, 10:50 AM confirm modal, tracking, guard-desk pickup pass, Ops Math / batch simulator, Live Tab inspector, and MCP Tools console. |
| **Local OAuth 2.1 + PKCE bridge** | [`bridge/server.js`](./bridge/server.js) | Zero-dependency Node 18+ bridge to `https://mcp.swiggy.com/food` using Dynamic Client Registration. Handles auth, token refresh, `initialize`, `tools/list`, and `tools/call`. |
| **Core rules engine** | [`extension/engine.js`](./extension/engine.js) | Fee settlement, unit economics, meal ranking, and live MCP response parsers. |

**Live vs simulated:** With the bridge running and OAuth completed, the panel shows **LIVE MCP** with real Swiggy Food tools (addresses, restaurant/menu search, arbitrary tool calls). Without a bridge session, BreakBox still runs end-to-end in simulated mode with local fallback meals. The content script on `swiggy.com` is strictly read-only (visible restaurant heading and ₹ prices); it never modifies Swiggy's DOM or reads auth/cookies/payment fields.

---

## 4. Run the Prototype

**Prerequisites:** Node.js 18+, Google Chrome.

### Step 1 — Start the local MCP bridge
```bash
cd /Users/bhakti/foodforthouht2.0
node bridge/server.js
```
The bridge listens on `http://127.0.0.1:8787` and connects to `https://mcp.swiggy.com/food`.

### Step 2 — Load the Chrome extension
1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** → select the `extension/` folder
4. Open **https://www.swiggy.com** and click the **Swiggy BreakBox** icon in Chrome's toolbar to open the side panel

### Step 3 — Connect live Swiggy MCP (recommended for demo)
1. Click **Connect Swiggy** in the side panel header
2. Sign in on Swiggy's official OAuth page (phone + OTP)
3. Close the confirmation tab and refresh the side panel — the status pill should show **LIVE MCP (N)**

> Tokens are stored strictly in memory inside `bridge/server.js` and are never written to disk. Restarting the bridge requires reconnecting. After code changes, click **Reload** on the extension in `chrome://extensions`. See [`extension/README.md`](./extension/README.md) for troubleshooting.

---

## 5. Demo Walkthrough (~90 seconds)

1. **0:00–0:15 — Setup & AI:** Show the `11:30 AM – 2:00 PM` window, set budget `₹160`, use AI *"Decide for me"*, add/remove multiple items in the cart.
2. **0:15–0:30 — Context & 1 km rule:** Show read-only Live Tab / MCP context; explain the ≤1 km eligibility rule that keeps food hot.
3. **0:30–0:45 — Checkout & Option B:** Highlight *Batch & Save* vs *Direct (Solo)*, `₹35` upfront fee, and the pre-prep confirmation promise. Tap **Schedule Pre-Order**.
4. **0:45–1:05 — 10:50 AM pop-up & refund:** Trigger the confirm modal; in **Ops Math / Demo Controls**, toggle batch size `1/4 → 4/4` to show the live refund (`₹0 → ₹20`) and economics change. Mention auto-confirm if missed in class; tap **Confirm & Start Cooking**.
5. **1:05–1:30 — Guard drop & MCP:** Advance tracking to **Dropped at Central Guard Desk**, show Pickup Pass `BB-402`, mark collected, then flash **MCP Tools** with a live tool call result.

**Prototype evaluation fit:**
- *Problem–solution fit:* every screen maps to the campus lunch pain and BreakBox pillars above.
- *Core user journey:* morning pre-order → pre-prep confirm/refund → synchronized prep & ≤4-bag run → guard-desk pickup.
- *Swiggy MCP usage:* real OAuth + `tools/list` + `tools/call` against `mcp.swiggy.com/food`.
- *Feasibility:* core interaction, economics, operations views, and handoff SOP all demonstrated without production infrastructure.

---

## 6. Repository Layout

```
.
├── README.md            # This document — submission overview and setup
├── REQUIREMENTS.md      # Competition brief, evaluation framework, checklist
├── BUSINESS_CASE.md     # Product decisions, slide-by-slide content, demo script
├── bridge/
│   └── server.js        # Local OAuth 2.1 + PKCE bridge to Swiggy Food MCP
└── extension/
    ├── manifest.json    # MV3 manifest
    ├── background.js    # Side-panel behavior & notifications
    ├── content.js       # Read-only swiggy.com context extraction
    ├── sidepanel.*      # Side-panel UI, styles, and interactions
    ├── engine.js        # Rules, fee/economics engine, MCP parsers
    ├── icons/           # Extension icons
    └── README.md        # Extension setup and live/simulated details
```

---

## 7. Before Final Submission

1. Replace the **Campus Validation** placeholders in [`BUSINESS_CASE.md`](./BUSINESS_CASE.md) with real campus name/city, interview sample size, 2–3 verbatim findings, and how they shaped BreakBox. Do not fabricate research data.
2. Record the ~90-second video walkthrough from Section 5, including a live MCP connection/tool call where available.
3. Verify the submission stays private — no public repository, deployment, or social showcase without Swiggy's approval.
