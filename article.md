# Why I Paired Deterministic Procurement Scoring With Hindsight Memory

A procurement assistant that forgets a buyer’s two-year warranty rule five minutes after hearing it will happily recommend the cheapest unreliable supplier in the database. That exact failure pushed me to rethink how state and context move through VendorIQ, a multi-agent procurement platform I built with React, Node.js, Express, MongoDB, and Hindsight.

When engineers wire an LLM to a business database, we usually spend 90% of our time on tool calling and prompt templates and almost none on what happens between sessions. For procurement work, transactional data belongs in a deterministic relational or document store—quotations, tax rates, delivery records, purchase orders, and approval gates cannot hallucinate or drift. Yet procurement decisions depend heavily on unstructured human context: preferred OEMs, shifting unit budget ceilings, minimum warranty policies, and the real reason a buyer chose one vendor over another last quarter. Storing those evolving facts in raw chat transcripts breaks quickly once a user updates a budget or switches devices.

## The Core Problem: Math Cannot Drift, Context Cannot Vanish

In commercial purchasing, optimizing blindly for the lowest unit price is a classic trap. A laptop quotation at ₹42,000 per unit looks attractive next to ₹44,000 or ₹45,000 until you factor in a 42% late-delivery rate and a 12-month warranty instead of 24 months.

Early on, I locked down all numeric calculations inside backend JavaScript functions. VendorIQ scores candidate quotations using an explicit, deterministic weighted formula: 30% price competitiveness, 25% delivery performance, 25% product quality, and 20% supplier reliability. An LLM never invents scores, calculates GST totals, or bypasses purchase-order approval gates.

That solved calculation accuracy, but it left the conversational layer completely stateless. A manager could tell the assistant *"I prefer Dell laptops with a two-year warranty"* in one session, come back later to ask *"Find laptops for my company"*, and receive a generic ranking that missed every personal constraint. Worse, if they bumped their budget ceiling from ₹50,000 to ₹65,000, naive keyword search risked surfacing both numbers out of context.

## System Overview and Stack

VendorIQ splits procurement workflows from supplier self-service across three role-scoped portals (`admin`, `procurement_manager`, and `vendor`):

- **Frontend:** React 18, Vite, Tailwind CSS, Recharts, and Framer Motion for executive dashboards, quotation matrices, approval queues, and vendor self-service portals.
- **Backend & Orchestration:** Node.js, Express, JWT authentication with role-based access control, Multer file uploads, `pdf-parse` and `tesseract.js` for PDF/image quotation extraction, and a five-agent orchestration pipeline (`orchestratorService.js`, `specializedAgents.js`, `toolRegistry.js`).
- **Structured Database:** MongoDB via Mongoose schemas (`Vendor`, `Quotation`, `PurchaseOrder`, `PerformanceRecord`, `RiskAssessment`, `ApprovalRequest`, `ProcurementMission`, `AgentExecutionLog`, `AgentMemory`).
- **Long-Term Agent Memory:** [Hindsight on GitHub](https://github.com/vectorize-io/hindsight) via `@vectorize-io/hindsight-client`, paired with MongoDB `AgentMemory` as a scoped metadata index and outage fallback.

## Splitting Responsibilities Between MongoDB and Hindsight

Before writing code, I drew a hard boundary so neither database duplicated the other:

- **MongoDB owns source-of-truth business state:** Vendor compliance documents, PDF line items, deterministic scoring weights, purchase order statuses, and approval records stay in Mongoose collections.
- **Hindsight owns evolving conversational memory:** Brand preferences, minimum warranty rules, active unit budget ceilings, vendor selection rationales (`"I selected ABC Technologies because their quotation was better"`), and completed mission decisions live in isolated Hindsight memory banks, implementing persistent [agent memory](https://vectorize.io/what-is-agent-memory) alongside transactional data.

Every assistant query (`/api/ai/assistant`) or procurement mission (`POST /api/missions`) runs the same flow:

```text
User Request (JWT verified)
  -> Derive isolated company + user Hindsight bankId
  -> Hindsight RECALL (with timeout & MongoDB fallback)
  -> Parse active constraints (brand, min warranty, budget cap, prior selections)
  -> Run deterministic backend scoring & tools over MongoDB records
  -> Selective RETAIN (deterministic documentId + replace mode)
  -> Return grounded answer + honest sync/recall status
```

## Isolating Memory Banks and Handling Real Edge Cases

The first architectural constraint was tenant and user isolation. Even inside the same manufacturing company, User A’s private sourcing preferences or negotiation rationale should not leak into User B’s sessions. Following the [Hindsight documentation](https://hindsight.vectorize.io/), I partitioned every user onto a dedicated `bank_id` derived exclusively from the verified server-side JWT payload in `backend/services/hindsightService.js`:

```javascript
const buildUserBankId = ({ company = 'NexaTech Manufacturing', userId = null, scope = 'user' } = {}) => {
  const { bankPrefix } = getHindsightConfig();
  const companySlug = slugify(company);
  if (scope === 'organization' || !userId) {
    return `${bankPrefix}_${companySlug}_org`;
  }
  const userSlug = String(userId).replace(/[^a-zA-Z0-9_-]/g, '');
  return `${bankPrefix}_${companySlug}_user_${userSlug}`;
};
```

Shared baseline policies sit in a separate `*_org` bank, while conversational interactions target `*_user_<userId>`. On the MongoDB fallback side, `AgentMemory` records enforce matching `scope` (`user` vs. `organization`) and `createdBy` filters, rejecting cross-user deletions with HTTP `403`.

The second constraint was defensive error handling. Every call to `@vectorize-io/hindsight-client` passes an `AbortSignal.timeout` so a slow remote call never stalls procurement APIs. More importantly, running integration tests against a live `hindsight-api` server uncovered two subtle failure modes that do not show up in textbook examples:

1. **Empty banks return HTTP 404 on initial recall:** When a newly registered user asks a question before any memory has been retained, `client.recall()` throws `"Bank '...' not found"` rather than returning an empty array. Treating that 404 as an expected empty state prevents fallback thrashing and noisy error logs.
2. **`getVersion()` returns 200 even when account credits are exhausted:** Checking health strictly via `/version` reported the memory service as healthy right before `retain` and `recall` failed on quota/billing checks. Tracking recent operational errors fixed that blind spot so the UI status endpoint truthfully switches to fallback mode:

```javascript
  } catch (err) {
    const safeMsg = formatSafeError(err);
    if (err.statusCode === 404 || /bank\s+['"]?[^'"]+['"]?\s+not found/i.test(safeMsg)) {
      clearOperationalError();
      return {
        ok: true,
        bankId,
        results: [],
        entities: {},
        emptyBank: true,
      };
    }
    recordOperationalError(err, safeMsg);
    console.warn(`[VendorIQ Hindsight] recall failed (${bankId}): ${safeMsg}`);
    return {
      ok: false,
      bankId,
      results: [],
      entities: {},
      statusCode: err.statusCode || null,
      error: safeMsg,
    };
  }
```

## Selective Retention and Updating Stale Constraints

Retaining every chat turn blindly quickly pollutes an agent’s context window with `"hello"`, `"thanks"`, and duplicate restatements. In `backend/services/memoryExtractorService.js`, `extractSelectiveMemories()` filters transient chatter first and extracts only structured procurement commitments: product/brand preferences, warranty minimums, INR unit budgets (including explicit increases like `"from ₹50,000 to ₹65,000"`), delivery limits, and vendor selection decisions with stated reasons.

To prevent duplicate writes on retries and stop outdated constraints from lingering, `retainMemoryWithStatus()` in `backend/services/agentMemoryService.js` assigns each mutable preference category a deterministic `documentId` and sets `updateMode: 'replace'` alongside MongoDB supersession:

```javascript
  const cfg = getHindsightConfig();
  let syncStatus = 'not_configured';
  let syncError = '';
  let lastSyncedAt = null;
  let hindsightResult = { ok: false, notConfigured: !cfg.configured, bankId, documentId };

  if (cfg.configured) {
    hindsightResult = await retainToHindsight({
      bankId,
      content: retainContent,
      context,
      metadata: {
        company,
        scope: effectiveScope,
        memoryType,
        memoryKey: memoryKey || documentId,
        vendorName: vendorName || '',
        productName: productName || '',
        userId: createdBy ? String(createdBy) : 'system',
      },
      documentId,
      tags,
      updateMode: 'replace',
      timestamp: new Date(),
      company,
      scope: effectiveScope,
    });

    if (hindsightResult.ok) {
      syncStatus = 'synced';
      lastSyncedAt = new Date();
    } else {
      syncStatus = 'fallback_only';
      syncError = hindsightResult.error || 'Failed to sync with Hindsight API';
    }
  }
```

Because `pref_budget_general` keeps a stable `documentId` and marks earlier MongoDB rows inactive when updated, replacing ₹50,000 with ₹65,000 updates Hindsight in place without leaving two competing ceilings active during subsequent queries. Crucially, the response back to the frontend reports `hindsightSynced` honestly—if Hindsight fails, VendorIQ stores the fallback record locally with `syncStatus: 'fallback_only'` and warns the caller rather than pretending the memory reached Hindsight.

## Connecting Recalled Memory to Deterministic Recommendations

Recalling facts only matters if downstream logic changes behavior based on them. Inside `handleProcurementQuery()` in `backend/services/aiAssistantService.js`, recalled memories are parsed into structured constraints (`preferredBrands`, `minWarrantyYears`, `activeBudgetInr`, `vendorSelections`) and applied directly against ranked MongoDB quotations:

```javascript
      if (memoryHints.minWarrantyYears) {
        const minMonths = memoryHints.minWarrantyYears * 12;
        const warrantyEligible = candidates.filter((c) => (c.warrantyMonths ?? 0) >= minMonths);
        if (warrantyEligible.length > 0) {
          candidates = warrantyEligible;
          appliedConstraintNotes.push(
            `Applied recalled minimum ${memoryHints.minWarrantyYears}-year (${minMonths}-month) warranty requirement`
          );
        } else {
          appliedConstraintNotes.push(
            `Note: None of the current quotations meet your recalled ${memoryHints.minWarrantyYears}-year warranty requirement`
          );
        }
      }

      if (memoryHints.activeBudgetInr) {
        const withinBudget = candidates.filter((c) => c.unitPrice <= memoryHints.activeBudgetInr);
        if (withinBudget.length > 0) {
          candidates = withinBudget;
          appliedConstraintNotes.push(
            `Filtered within recalled unit budget of ₹${memoryHints.activeBudgetInr.toLocaleString('en-IN')}`
          );
        } else {
          appliedConstraintNotes.push(
            `Warning: Current quotations exceed your recalled unit budget of ₹${memoryHints.activeBudgetInr.toLocaleString('en-IN')}`
          );
        }
      }
```

This keeps all arithmetic deterministic while making conversational preferences actionable. The recommendation UI surfaces a clear **Recalled Context (Hindsight)** banner showing which constraints narrowed the candidate pool, and users can inspect, query via TEMPR recall, or delete individual documents from `/agent-history` (which calls `client.deleteDocument()` on Hindsight and archives the local record).

## Before and After: Real Interactions With Hindsight

Running our nine-case integration suite directly against a live `hindsight-api` instance shows the concrete difference persistent memory makes:

- **Before Hindsight:** A manager says *"I prefer Dell laptops with a two-year warranty."* In the next session they ask *"Find laptops for my company."* The copilot treats the prompt in isolation, runs the default ranking, and ignores warranty rules. Asking *"Which vendor did I select previously and why?"* returns nothing.
- **After Hindsight (`retain` + `recall`):**
  1. Sending *"I prefer Dell laptops with a two-year warranty"* stores `pref_product_laptop` via `client.retain()` (`hindsightSynced: true`), while small talk like *"Hello thanks!"* is skipped.
  2. Asking *"Find laptops for my company"* triggers `client.recall()`, applies the 24-month warranty filter to drop 12-month bids, recommends Vertex IT Systems (₹44,000/unit, score 93.3/100), and notes the recalled Dell SKU requirement.
  3. Recording *"I selected ABC Technologies because their quotation was better"* lets User A recall the exact decision later, while User B (`admin@nexatech.in`) in the same company sees zero cross-user leakage.
  4. Updating *"My budget has increased from ₹50,000 to ₹65,000"* replaces `pref_budget_general` in place, so subsequent queries return ₹65,000 without surfacing ₹50,000.
  5. Stopping Hindsight mid-run triggers a clean fallback to scoped MongoDB queries without crashing any endpoint.

## Lessons Learned

- **Keep scoring math deterministic.** Delegating weighted rankings to an LLM introduces silent drift; combining deterministic JS scoring with Hindsight extraction keeps numbers exact and context persistent.
- **Make health checks operational.** Checking `/version` alone misses billing or quota errors; tracking recent `retain`/`recall` failures keeps status endpoints honest.
- **Use deterministic `documentId` replacement.** Stable IDs with `updateMode: 'replace'` prevent retry duplicates and budget-update conflicts.
- **Derive `bank_id` strictly server-side.** Computing namespaces from verified JWT claims prevents cross-user leaks by construction.
- **Fail loudly on sync status, gracefully on reads.** Falling back to MongoDB keeps users unblocked, while returning `hindsightSynced: false` avoids misleading confirmations.

## Conclusion

Integrating Hindsight reinforced that durable agent memory comes down to clear boundaries: MongoDB for transactional records, Hindsight for isolated preference memory, selective retention with replacement semantics, and honest outage fallbacks. Once those pieces are in place, procurement assistants stop resetting on every prompt and behave like dependable engineering tools.
