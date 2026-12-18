# VendorIQ – Intelligent Vendor Relationship Agent

> **"Smarter Suppliers. Safer Decisions. Better Business."**

VendorIQ is an AI-powered procurement intelligence platform built for **NexaTech Manufacturing** (demonstration company) to evaluate suppliers, parse PDF/OCR quotations, score vendors deterministically beyond lowest-price traps, detect supply-chain risks early, and assist procurement teams via a grounded natural-language copilot.

---

## Key Capabilities

- **Executive Overview Dashboard**: 6 real-time KPIs, 5 interactive Recharts visualizations, pending approvals, high-risk notifications, AI-recommended vendors, and upcoming contract renewals.
- **Vendor Management & 360° Profiles**: Full CRUD, search, category/status filtering, performance sorting, compliance document tracking, and unified vendor activity timelines.
- **AI Quotation Analyzer (PDF & OCR)**: Upload commercial PDFs or scanned image quotations (`multer` + `pdf-parse` + `tesseract.js`), normalize pricing/GST/delivery/warranty/payment terms, flag missing fields, and compare quotations side-by-side.
- **Explainable Recommendation Engine & What-If Simulator**:
  - Deterministic formula: `Final Score = (Price × 0.30) + (Delivery × 0.25) + (Quality × 0.25) + (Reliability × 0.20)`
  - Explains why the top vendor beats cheaper alternatives, calculates cost savings in INR (`₹`), supports human override with a recorded reason, and includes a live What-If Procurement Simulator.
- **AI Risk Early-Warning System**: Evaluates repeated delivery delays, rising product complaints, price spikes (`>10%`), expiring/expired contracts, missing compliance docs, and declining performance. Marks vendors with `<3` historical records as **Preliminary Risk Assessments**.
- **VendorIQ Intelligence Copilot, Hindsight Memory & Negotiation Assistant**: Natural-language Q&A strictly grounded in MongoDB records with [Hindsight](https://github.com/vectorize-io/hindsight) long-term conversational memory (`retain` / `recall` isolated per user & business, plus automatic MongoDB fallback), alongside a tone-controlled negotiation message generator with explicit user send confirmation.
- **Purchase Order Lifecycle & Analytics**: End-to-end PO creation, human approval, delivery tracking (auto-updates vendor SLA stats), printable PO view, filtered analytics, and downloadable CSV reports.

---

## Project Structure

```text
vendoriq/
  backend/
    config/         # MongoDB connection with optional embedded fallback
    models/         # 9 Mongoose schemas (User, Vendor, Quotation, PurchaseOrder, PerformanceRecord, RiskAssessment, Notification, Contract, NegotiationHistory)
    controllers/    # REST API controllers
    routes/         # Express route modules
    middleware/     # JWT auth, RBAC, Multer file validation, error handling
    services/       # PDF/OCR extraction, scoring engine, risk engine, AI assistant, negotiation, LLM wrapper
    utils/          # NexaTech Manufacturing demo dataset seeder
    server.js       # Express entry point
  frontend/
    src/
      components/   # Reusable UI components (StatCard, Modal, Badge, etc.)
      layouts/      # Dark Navy SaaS sidebar & Smart Alerts header
      pages/        # Overview, Vendors, VendorProfile, Quotations, Recommendations, RiskIntelligence, PurchaseOrders, Analytics, Assistant, Settings, Login
      services/     # Axios API client
      hooks/        # Auth context
      utils/        # INR currency & date formatters
  .env.example
  README.md
```

---

## Setup Instructions

### 1. Environment Variables
Copy `.env.example` to `backend/.env`:
```bash
cp .env.example backend/.env
```
Configure `MONGO_URI` (local MongoDB or MongoDB Atlas) and `JWT_SECRET`.
- If a local `mongod` service is unavailable and `USE_MEMORY_DB_FALLBACK=true`, VendorIQ automatically boots an embedded MongoDB instance via `mongodb-memory-server` so the demo works reliably out of the box.
- Optionally set `LLM_PROVIDER=openai` (with `OPENAI_API_KEY`) or `LLM_PROVIDER=gemini` (with `GEMINI_API_KEY`). Leave blank to run in **Deterministic Demo Intelligence Mode**.
- Optionally configure **Hindsight Long-Term Agent Memory** via `HINDSIGHT_API_URL` and `HINDSIGHT_API_KEY` (see [docs/HINDSIGHT_MEMORY.md](docs/HINDSIGHT_MEMORY.md)). When `HINDSIGHT_API_URL` is omitted or unreachable, VendorIQ automatically falls back to scoped MongoDB `AgentMemory`.

### 2. Install & Run Backend
```bash
cd vendoriq/backend
npm install
npm run dev
```
The backend starts on `http://localhost:5050` (configurable via `PORT` in `.env`) and automatically seeds the **NexaTech Manufacturing** demo dataset on first boot if the database is empty.

### 3. Install & Run Frontend
```bash
cd vendoriq/frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### Demo Credentials
- **Procurement Manager**: `manager@nexatech.in` / `Manager@123`
- **Administrator**: `admin@nexatech.in` / `Admin@123`

---

## 3–5 Minute Hackathon Demonstration Workflow

1. **Login (15s)**: Click **Procurement Manager** quick-demo login on `/login`.
2. **Overview Dashboard (45s)**: Highlight the 6 KPIs (Total Purchase Value, Potential Cost Savings, High-Risk Vendors) and interactive expenditure/performance charts.
3. **AI Quotation Analyzer (60s)**: Open **Quotations**, click **Sample PDF** to download a realistic vendor quote, upload it via **Upload PDF / OCR Quote**, and show the Side-by-Side Comparison Matrix proving why *Apex Microsystems* (`₹45,000`, 5d, Q:95) beats *BudgetTech* (`₹42,000`, 12d, Q:72).
4. **Explainable AI & What-If Simulator (60s)**: Open **AI Recommendations**, inspect the `30/25/25/20` score breakdown, launch the **What-If Procurement Simulator**, adjust price/delivery sliders, and show live winner recalculation.
5. **Risk Early-Warning & Copilot (60s)**: Open **Risk Intelligence** to show *ABC Supplies* (`Critical` risk due to +16.2% price spike, expired contract, and delays) and *Deccan Packaging* (`Preliminary Assessment`), then open **AI Assistant** and ask: *"Which vendor should I select for 100 laptops?"* and generate a negotiation draft.
