# Swiggy BreakBox — Business Case & Demo Script

> **Competition:** Swiggy Food for Thought 2.0  
> **Confidentiality:** Do not publish, showcase, or share publicly without prior Swiggy approval.  
> **Companion Deliverables:**
> - 5-Slide Interactive / Printable Deck: [deck/index.html](file:///Users/jahnavibandarupalli/foodforthouht2.0/deck/index.html)
> - Interactive Webapp Prototype: [prototype/index.html](file:///Users/jahnavibandarupalli/foodforthouht2.0/prototype/index.html)

---

## Locked Product Decisions
| Decision | Final Spec |
|---|---|
| Lunch Window | **Single fixed lunch window, same for all students: `11:30 AM – 2:00 PM`** |
| Edit / Cancel & Confirm | **Pre-prep confirmation pop-up (`10:50 AM`, T−40 min)** right before kitchen starts cooking: *Confirm / Edit / Cancel* |
| Missed Pop-up Fallback | **Auto-confirm** so students in class don't miss lunch |
| Batching Visibility | **Invisible backend batching**; students just toggle **Batch & Save** vs **Direct (Solo)** |
| Fee Settlement | **Option B:** Charge full delivery fee upfront (`₹35`); auto-refund difference when prep starts if `2–4` orders batch (`₹11 / ₹17 / ₹20` back) |
| Pickup Radius & Cap | **≤ 1 km restaurant radius** combined in one run; **max 4 orders per delivery partner** |
| Handoff Point | **100% prepaid**, dropped at central campus point with the **security guard** (labeled bag + drop photo proof) |
| AI Role | Ranks nearby warm meals by taste history & budget + opt-in **“Decide for me”** auto-pick (gated by the pre-prep confirmation pop-up) |

---

## Slide-by-Slide Content & Speaker Notes (≤ 5 Slides)

### Slide 1 — Campus Insight & Problem
- **Core problem:** College students typically get ~60 minutes for lunch. Ordering on-demand and waiting for delivery consumes much of it, pushing them toward crowded canteens, compromises, or skipped meals.
- **Why Swiggy should solve it:** Swiggy already operates the restaurants, delivery fleet, payments, tracking, and personalization layer. BreakBox wins incremental lunch orders currently lost to canteens or skipped meals instead of discounting chaotic 1:1 peak deliveries.
- **Primary Campus Validation (REQUIRED — replace with real notes before exporting PDF!):**
  - Method: Informal student interviews on campus
  - Campus: `[Add campus name & city]`
  - Sample size: `[N] students interviewed`
  - Key findings: `[Insert 2–3 real patterns/quotes — e.g., wait pain, fee sensitivity, lunch budget, canteen crowding]`
  - How findings shaped BreakBox: `[Link directly to fixed lunch window, guard desk drop, budget filter, or AI auto-pick]`

### Slide 2 — Proposed Solution: Swiggy BreakBox
- Four pillars:
  1. **Fixed-window pre-order** (`11:30 AM – 2:00 PM`) with `10:50 AM` **Confirm / Edit / Cancel** pop-up (auto-confirm if missed).
  2. **Invisible Batch & Save** + **Option B auto-refund** (pay `₹35` upfront, refund up to `₹20` when matched; single orders still go through).
  3. **Strict 1 km cluster & max 4 orders/rider** (protects food temperature and punctual drop).
  4. **AI Meal Engine (“Decide for me”)** + **prepaid central guard desk handoff**.
- Scope fit: Food ordering & discovery, delivery & fulfilment, student affordability, campus experiences, AI-led suggestions. Primary tie-in: **Swiggy Food** (Swiggy One Student & Dineout quick-pickup noted under scale).

### Slide 3 — User Journey & Ecosystem Value
- Flow: *Morning Pre-Order & AI Pick → Checkout Toggle → 10:50 AM Confirm Pop-up & Refund → 11:00 AM Synchronized Prep & ≤4-Bag Run → 11:35 AM Prepaid Guard Desk Pickup*.
- Covers all 4 stakeholders:
  - **Students:** predictable break, up to 57% lower fee (`₹35 → ₹15`), zero decision fatigue, final pre-prep control.
  - **Restaurants:** predictable off-peak tickets, travel-safe curated items, zero COD rejects.
  - **Delivery partners:** `₹72` trip earnings at 4/4 (+50% vs `₹48` single peak order), ~1 min guard desk drop, ≤1 km ring.
  - **Swiggy Ops:** existing fleet/UPI rails, T−25 min backup reassignment, MCP-ready adapter layer, photo-proof SOP.

### Slide 4 — Business Impact & Unit Economics *(Illustrative Pilot Assumptions)*
Assumptions: **₹150 AOV**, **20% restaurant commission (`₹30`)**, **rider base `₹42` + `₹10`/extra bag** (zero gate wait), **ops/thermal bag `₹4`/ord**, **PG/support `₹5`/ord**. Baseline single peak order assumes `₹48` rider payout and `₹5` PG/support.

| Scenario | Student Fee (Refund) | Rider Total | Rider / Ord | Ops + PG | Net CM / Ord |
|---|---:|---:|---:|---:|---:|
| Baseline peak (1:1) | ₹35 (—) | ₹48 | ₹48.0 | ₹5 | +₹12.0 |
| BreakBox · 1/4 (Solo) | ₹35 (₹0) | ₹42 | ₹42.0 | ₹9 | +₹14.0 |
| BreakBox · 2/4 | ₹24 (−₹11) | ₹52 | ₹26.0 | ₹9 | +₹19.0 |
| BreakBox · 3/4 | ₹18 (−₹17) | ₹62 | ₹20.7 | ₹9 | +₹18.3 |
| BreakBox · 4/4 (Max) | ₹15 (−₹20) | ₹72 | ₹18.0 | ₹9 | +₹18.0 |

- **Illustrative campus monthly GMV:** `40 orders/day × 22 college days × ₹150 AOV = ₹1.32L GMV/campus/month` (single window).
- **Cannibalization guardrail:** Fee discount unlocks *only* when real batch density exists, so switched users stay margin-accretive (`+₹12 → +₹18` at 4/4).

### Slide 5 — Execution Plan: Pilot, Cost, Risks & Scale
- **Roadmap:** 4-week pilot (1 campus, 1 fixed lunch window, 4–5 kitchens ≤1 km, guard desk) → Months 2–4 (3–5 campuses, staggered slots, live Swiggy MCP, Swiggy One Student) → Month 5+ (city campus playbook, evening snacks, Dineout takeaway).
- **4-Week Pilot Cost Estimate (`~₹28,000`):** insulated batch bags & tags (`₹8k`), drop rack & signage (`₹4k`), campus comms/lead (`₹8k`), trial promo/recovery buffer (`₹8k`).
- **Go / No-Go KPIs:** `≥92%` on-time drop (`±5 min`), `≥2.8` avg orders/run, `≥30%` W4 repeat rate, `≤₹24` rider cost/order, `<2%` bag mix-ups.
- **Risks & Mitigations:** Written campus security approval; auto-confirm fallback if pop-up missed; T−25 min rider fallback to priority fleet; strict 1 km + max-4 cap + travel-safe menu + labeled bags; holiday/exam auto-pause.

---

## 90-Second Prototype Video Walkthrough Script
1. **0:00–0:15 (Setup & AI):** Show `11:30 AM – 2:00 PM` fixed window, set budget `₹160`, toggle **AI “Decide for me”**, click **Let AI Pick My Lunch**.
2. **0:15–0:30 (1 km Rule):** Briefly switch to **1 km Cluster** tab showing 4 eligible restaurants (`0.4–0.9 km`) vs the dimmed `1.6 km` restaurant excluded to keep food hot.
3. **0:30–0:45 (Checkout & Option B):** Point out invisible **Batch & Save** vs **Direct (Solo)**, `₹35` upfront prepaid fee, and the pre-prep confirmation promise. Tap **Pre-order & Pay**.
4. **0:45–1:05 (Pre-Prep Pop-up & Refund):** Trigger the **10:50 AM Confirm Pop-up**, toggle batch size `1/4 → 4/4` in the side console to show the live refund changing (`₹0 → ₹20`), mention auto-confirm if missed in class, tap **Confirm & Start Cooking**.
5. **1:05–1:30 (Guard Drop, Ops & MCP):** Advance tracking to **Dropped at Central Guard Desk**, show Pickup Pass `BB-402`, click **Mark Order Collected**, and flash **Restaurant Ticket**, **Rider Manifest**, and **MCP Adapter** logs.

---

## Quick Note on Swiggy MCP
No live Swiggy MCP endpoint/credentials were configured in this workspace during build, so [prototype/mcp-adapter.js](file:///Users/jahnavibandarupalli/foodforthouht2.0/prototype/mcp-adapter.js) cleanly abstracts `search_restaurants`, `get_menu`, `get_user_profile`, and `finalize_batch` over a realistic local 1 km campus dataset. If you get a live Swiggy MCP proxy URL before recording, paste it into the **MCP Adapter** tab in the prototype UI.
