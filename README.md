# Swiggy BreakBox — Food for Thought 2.0

Interactive prototype and 5-slide business case submission for **Swiggy Food for Thought 2.0**.

> **Confidentiality:** Do not publish, showcase, or share this prototype or submitted material publicly without prior approval from Swiggy.

## Deliverables
- **Requirements & Tracker:** [REQUIREMENTS.md](./REQUIREMENTS.md)
- **Business Case Source, Unit Economics & Demo Script:** [BUSINESS_CASE.md](./BUSINESS_CASE.md)
- **5-Slide Printable Deck (16:9):** [deck/index.html](./deck/index.html)
- **Interactive Webapp Prototype:** [prototype/index.html](./prototype/index.html)

## Run Locally (Zero Dependencies)
Because the prototype uses ES modules, serve the repo over HTTP locally:

```bash
python3 -m http.server 8080
```

Then open:
- **Prototype:** `http://localhost:8080/prototype/`
- **5-Slide Deck:** `http://localhost:8080/deck/` (click **Export PDF (5 Slides)** to print/save landscape 5-page PDF)

## Before Final Submission
1. Replace the highlighted **Campus Validation** placeholders on Slide 1 of [deck/index.html](./deck/index.html) (and in [BUSINESS_CASE.md](./BUSINESS_CASE.md)) with your real campus name, interview count, and 2–3 exact takeaways.
2. *(Optional)* If you obtain a live Swiggy MCP endpoint/proxy, paste it inside the **MCP Adapter** tab of the prototype.
3. Record a crisp ~90-second video walkthrough using the checklist in the prototype's **Demo Controls** tab.
4. Keep this repository private.
