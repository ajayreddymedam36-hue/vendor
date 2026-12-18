# Hindsight Agent Memory Architecture in VendorIQ

VendorIQ integrates **Hindsight** ([GitHub](https://github.com/vectorize-io/hindsight), [Documentation](https://hindsight.vectorize.io/)) via the official `@vectorize-io/hindsight-client` SDK as its primary long-term conversational and preference memory engine, while keeping **MongoDB (Mongoose)** as the system of record for structured procurement data and fallback persistence.

---

## 1. Division of Responsibilities: Hindsight vs. MongoDB

| Layer | Responsibility | Data Stored |
| :--- | :--- | :--- |
| **Hindsight (Primary Agent Memory)** | Long-term conversational memory, TEMPR semantic/keyword/graph/temporal recall, evolving preferences | User product & brand preferences, minimum warranty constraints, active unit budgets, vendor selection rationales, mission decision summaries, human approval rationales |
| **MongoDB (Structured Database & Fallback)** | Transactional business data, deterministic calculations, RBAC isolation, memory sync index & outage fallback | `Vendor`, `Quotation`, `PurchaseOrder`, `PerformanceRecord`, `RiskAssessment`, `Contract`, `NegotiationHistory`, `ApprovalRequest`, `ProcurementMission`, `AgentExecutionLog`, `User`, and `AgentMemory` (indexed fallback/metadata) |

---

## 2. Multi-User & Business Isolation

Memory isolation is enforced server-side before any Hindsight or MongoDB operation:

- **Isolated Hindsight Memory Banks (`bank_id`):**
  Every authenticated user receives a dedicated memory bank ID derived in `backend/services/hindsightService.js`:
  ```text
  <HINDSIGHT_BANK_PREFIX>_<company-slug>_user_<userId>
  ```
  Shared organizational baseline rules (such as seeded company policies) use a separate `<HINDSIGHT_BANK_PREFIX>_<company-slug>_org` bank. Private conversational preferences retained for User A are never written to or queried from User B's bank—even within the same organization.
- **Scoped MongoDB Ownership Checks:**
  In `AgentMemory` (`backend/models/AgentMemory.js`), records carry `company`, `scope` (`'user'` | `'organization'`), `createdBy`, `hindsightBankId`, and `hindsightDocumentId`. All list, recall-fallback, and delete endpoints verify ownership server-side from `req.user` (`403` on cross-user delete attempts).

---

## 3. Selective `RETAIN` Workflow

VendorIQ never writes small talk or greetings blindly into Hindsight:

1. `backend/services/memoryExtractorService.js` (`extractSelectiveMemories`) inspects incoming conversational inputs and distinguishes transient chatter from durable procurement facts:
   - **Product, brand & warranty requirements** (e.g., `"I prefer Dell laptops with a two-year warranty"`) -> `memoryKey: pref_product_laptop`
   - **Unit budget limits & updates** (e.g., `"My budget has increased from ₹50,000 to ₹65,000"`) -> `memoryKey: pref_budget_general`
   - **Vendor selection decisions & reasons** (e.g., `"I selected ABC Technologies because their quotation was better"`) -> `memoryKey: decision_vendor_selected_<slug>`
2. `backend/services/agentMemoryService.js` (`retainMemoryWithStatus`) derives a deterministic `documentId` from `memoryKey` and calls `client.retain(bankId, content, { documentId, updateMode: 'replace', timestamp, context, metadata, tags, signal })`.
   - Updating a mutable preference (such as increasing a budget from ₹50,000 to ₹65,000) replaces the prior Hindsight document with `updateMode: 'replace'` and marks older MongoDB fallback documents sharing the same `memoryKey` as `isActive: false`, ensuring stale ceilings are not treated as current.

---

## 4. `RECALL` Integration in AI Assistant & Master Orchestrator

### AI Procurement Copilot (`backend/services/aiAssistantService.js`)
1. **Recall Before Response:** `handleProcurementQuery(question, user)` calls `recallMemoriesWithContext(...)` before intent ranking/scoring.
2. **Constraint Application:** `parseRecalledHints(memories)` extracts active brand preferences, warranty minimums, budget caps, and prior vendor selections so deterministic recommendation logic filters and annotates candidate quotations automatically.
3. **Selective Retain After Evaluation:** Newly stated durable constraints or decisions are retained selectively into Hindsight + MongoDB with explicit sync status reporting (`hindsightSynced: true/false`).

### Multi-Agent Master Orchestrator (`backend/agents/orchestratorService.js`)
1. **`createAndLaunchMission`:** Performs Hindsight `recall` for the user/company before building the dynamic execution plan, records `memoryUsed` and `memoryStatus` on `ProcurementMission`, and logs `MEMORY_RECALLED` or `MEMORY_FALLBACK` in `AgentExecutionLog`.
2. **`runMissionExecution`:** Upon mission completion, retains the recommended supplier summary with deterministic `memoryKey: mission_<missionCode>`.

---

## 5. Error Handling & Fallback Guarantees

- Every Hindsight SDK call enforces an `AbortSignal.timeout(HINDSIGHT_TIMEOUT_MS)`.
- Connection failures, timeouts, 4xx/5xx responses, or invalid JSON shapes are caught without crashing VendorIQ or logging bearer tokens / private memory payloads.
- If Hindsight is unavailable or unconfigured during **Recall**, `agentMemoryService.js` automatically falls back to scoped MongoDB `AgentMemory` queries and sets `retrievalStatus.fallbackUsed = true`.
- If Hindsight is unavailable during **Retain**, VendorIQ persists the record locally with `syncStatus: 'fallback_only'` and returns an explicit warning—never claiming Hindsight retention succeeded when the remote call failed.

---

## 6. Environment Configuration

Add these variables to `backend/.env` (and your Vercel project environment variables for deployment):

```env
HINDSIGHT_ENABLED=true
HINDSIGHT_API_URL=http://localhost:8888
HINDSIGHT_API_KEY=
HINDSIGHT_TIMEOUT_MS=5000
HINDSIGHT_RECALL_BUDGET=mid
HINDSIGHT_BANK_PREFIX=vendoriq
```

For Hindsight Cloud or an authenticated instance, set `HINDSIGHT_API_URL=https://api.hindsight.vectorize.io` and provide `HINDSIGHT_API_KEY=hsk_...`.

To run Hindsight locally with Docker:
```bash
docker run --rm -it -p 8888:8888 -p 9999:9999 \
  -e HINDSIGHT_API_LLM_API_KEY=$OPENAI_API_KEY \
  -v $HOME/.hindsight-docker:/home/hindsight/.pg0 \
  images.hindsight.ai/hindsight:latest
```

---

## 7. API Endpoints Added / Updated

- `GET /api/agents/memory/status` — Returns live Hindsight connectivity (`getVersion`), active mode (`hindsight-primary` vs. `mongodb-fallback`), and the authenticated user's isolated `userBankId`.
- `GET /api/agents/memory/recall?q=...` — Runs Hindsight `recall` (with MongoDB fallback) scoped strictly to the authenticated user & organization shared policies.
- `GET /api/agents/memory` — Lists active scoped memories (`scope`: `user` | `organization`) alongside live Hindsight status.
- `POST /api/agents/memory` — Creates a scoped memory in Hindsight + MongoDB and reports `hindsightSynced`.
- `DELETE /api/agents/memory/:id` — Enforces ownership (`403` across users on private memories), deletes the document from Hindsight (`deleteDocument`), and archives the MongoDB record.

---

## 8. Running Tests

```bash
cd vendoriq/backend
npm test
```

To run the integration test suite against a live Hindsight server instead of the ephemeral HTTP contract listener:
```bash
LIVE_HINDSIGHT_TEST_URL=http://localhost:8888 npm test
```
