# Swiggy BreakBox — Food for Thought 2.0

Chrome extension prototype and 5-slide business case submission for **Swiggy Food for Thought 2.0**.

> **Confidentiality:** Do not publish, showcase, or share this prototype or submitted material publicly without prior approval from Swiggy.

## Deliverables
- **Requirements & Tracker:** [REQUIREMENTS.md](./REQUIREMENTS.md)
- **Business Case Source, Unit Economics & Demo Script:** [BUSINESS_CASE.md](./BUSINESS_CASE.md)
- **5-Slide Printable Deck (16:9):** [deck/index.html](./deck/index.html)
- **Chrome Extension Prototype:** [extension/](./extension/) (side panel + live Swiggy MCP bridge)

## Run the Extension Prototype

### 1) Start the local Swiggy MCP bridge (for live MCP)
```bash
node bridge/server.js
```
Bridge runs on `http://127.0.0.1:8787` (tokens kept in memory only).

### 2) Load the extension in Chrome
1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** → select the `extension/` folder
4. Open https://www.swiggy.com and click the **Swiggy BreakBox** toolbar icon

### 3) Connect live Swiggy MCP (optional but recommended for demo)
- In the side panel, click **Connect Swiggy**, complete OAuth, then refresh status.
- See [extension/README.md](./extension/README.md) for details.

## View the Deck
```bash
python3 -m http.server 8080
```
Open `http://localhost:8080/deck/` and click **Export PDF (5 Slides)** to print/save the 5-slide PDF.

## Before Final Submission
1. Replace the highlighted **Campus Validation** placeholders on Slide 1 of [deck/index.html](./deck/index.html) (and in [BUSINESS_CASE.md](./BUSINESS_CASE.md)) with your real campus name, interview count, and 2–3 exact takeaways.
2. Record a crisp ~90-second video walkthrough showing the end-to-end BreakBox flow (and live MCP tool call if available).
3. Keep this repository private.
