# Swiggy BreakBox — Chrome Side Panel Extension + Live Swiggy MCP Bridge

Works **alongside the real `swiggy.com` webapp** as a Manifest V3 Chrome Side Panel add-on, backed by a tiny zero-dependency local Node.js bridge that connects directly to **`https://mcp.swiggy.com/food`** using **OAuth 2.1 + PKCE + Dynamic Client Registration**.

> **Confidentiality:** Keep this repo and any demo recordings private per Swiggy Food for Thought 2.0 rules. Tokens live strictly in memory inside `bridge/server.js` and are never written to disk.

---

## 1. Start the Local Swiggy MCP Bridge

```bash
node bridge/server.js
```

This listens on `http://127.0.0.1:8787` and connects to `https://mcp.swiggy.com/food`.

*(Tip: if Swiggy's OAuth server rejects port `8787` in the redirect URI during registration, stop it and run with `PORT=80 REDIRECT_URI=http://localhost/callback node bridge/server.js` — or pass the exact error shown in the browser back to me.)*

## 2. Load the Extension in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked** → select the `extension/` folder inside this repo
4. Open **`https://www.swiggy.com`** and click the orange **B** **Swiggy BreakBox** icon in Chrome's toolbar to open the Side Panel!

## 3. Connect Live Swiggy MCP

1. Inside the Side Panel header, click **Connect Swiggy**.
2. Sign in on Swiggy's official OAuth page with your phone number + OTP.
3. Close the confirmation tab, click **↻** in the Side Panel, and verify the pill turns green: **`LIVE MCP (N)`**.

## What Is Live vs Simulated
- **LIVE MCP (`https://mcp.swiggy.com/food`):** OAuth sign-in, live `tools/list`, saved Swiggy addresses, real restaurant/menu searches, and arbitrary live tool calls in the **MCP Tools** tab.
- **SWIGGY TAB (read-only):** Reads visible restaurant heading & ₹ prices from the active `swiggy.com` tab without altering Swiggy's page.
- **SIMULATED BREAKBOX:** Fixed `11:30 AM – 2:00 PM` window, AI budget ranking, invisible `Batch & Save` (`≤1 km`, `max 4 orders/rider`), Option B upfront fee + auto-refund (`₹0 / ₹11 / ₹17 / ₹20`), `10:50 AM` Confirm/Edit/Cancel pop-up (auto-confirm if missed), and prepaid Guard Desk pickup pass (`BB-402`).
