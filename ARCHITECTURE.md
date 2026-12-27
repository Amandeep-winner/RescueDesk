# RescueDesk architecture

## Request flow

```mermaid
flowchart LR
  UI[Customer web chat] --> W[Cloudflare Worker]
  Ops[Ops desk] --> W
  Eval[Evaluation hooks] --> W
  W -->|demo| D[Demo Desk object]
  W -->|key digest| E[Evaluator Desk object]
  D --> A[Shared turn handler]
  E --> A
  A --> C[Local language and intent detection]
  C --> G[Validation and confirmation]
  G --> DB[(Tenant SQLite and KV)]
  DB --> T[Rate-limited TMS client]
  T --> S[Dellivery sandbox]
  S -->|paginated NDR feed| D
  Jobs[Durable alarms] --> DB
```

The diagram shows shared code paths.
Each Desk instance owns separate storage and a separate request budget.
There is no global table of evaluation conversations exposed to the public desk.
The browser serves plain HTML, CSS and JavaScript using the same origin as the API.

## Data model

| Record | Fields and invariants |
| --- | --- |
| cases | Random case ID, unique ndr, hashed contact, updated timestamp, next due time, compact summary and JSON state |
| Conversation state | AWB, brand, city, reason, language, collected fields, proposal, status, timestamps and ordered entries |
| Proposal | Action, validated fields and unique operation key, replaced by a correction |
| Pending operation | Confirmed proposal saved before the write, retry time and TMS result when known |
| Entries | Timestamp, role and chat text or activity label, returned only with an individual case |
| Object KV | Rolling request timestamps, page cursor, next polling time, contact suppression, demo throttle and evaluator key for retries |

The evaluator key is stored server-side in its tenant's Durable Object storage.
The demo credential is a Cloudflare secret.
A conversation ID combines an evaluator routing digest with a random UUID.
Treat it as private.
Do not use the unauthenticated demo for real customer data.
The application logs only error categories or status codes.
Shipment phone numbers are reduced to tenant-scoped contact digests.
Addresses remain in conversation state and the authorized TMS update.
The sandbox creates synthetic cases with a shared placeholder phone, so explicit New demo scenarios use their own fictional identity.

## Conversation and delivery guarantees

1. Opening the public desk starts a poll of open NDRs.
   The alarm walks next_page, ignores known IDs, and starts another sweep ten minutes after the last page.
   Evaluation starts with an AWB lookup using the supplied key.
2. Each turn is serialized per conversation.
   The handler detects opt-outs, safety issues and language before extracting fields.
   A character-trigram nearest-neighbor classifier handles uncertain paraphrases using cosine similarity and a confidence margin.
   It can request clarification or handoff and cannot authorize writes.
3. The agent checks the IST date range, Sunday exclusion and supported slots.
   Address changes require a numbered line, landmark, shipment city and serviceability check.
   The latest proposal must be confirmed before executing.
4. Save the operation, schedule a recovery alarm and sync storage before sending its Idempotency-Key.
   The same payload and key survive retries.
   Limit all calls for a key to 30 in a rolling minute and honor Retry-After with bounded per-attempt retries.
   After ambiguous failures, read back the shipment and compare the relevant state.
   If still unverified, keep the operation pending and retry from the alarm.
5. The activity view records requests, verified results, messages and operator actions.
   A silent customer gets one reminder after 30 minutes and reaches the desk 30 minutes later.
   Takeover invalidates the pending conversational proposal and pauses automation.
   STOP suppresses contact immediately and requests TMS opt-out even during takeover.

## TMS surface

All paths below use the organizer's fixed sandbox origin, bearer authentication and the /v1 prefix.

| Operation | Path |
| --- | --- |
| Read NDRs | GET /ndr with status, page, per_page or awb |
| Verify shipment | GET /shipments/{awb} |
| Verify serviceability | GET /pincodes/{pincode} |
| Schedule | POST /shipments/{awb}/reattempt |
| Correct address | POST /shipments/{awb}/address |
| Initiate prepaid | POST /shipments/{awb}/payment-mode |
| Return | POST /shipments/{awb}/rto |
| Suppress | POST /shipments/{awb}/opt-out |
| Create fictional case | POST /sandbox/ndr |

## Trade-offs and limits

- Durable Objects avoid a separate queue and database server and preserve state when browsers disconnect.
  A single tenant can hit the TMS budget, so interactive requests may wait for capacity.
- A local classifier and approved templates keep private messages out of model prompts and make business actions auditable.
  Unusual phrasing can require a human, and extra languages need new examples and reviewed copy.
- The queue reads compact summaries and keeps a warm cache invalidated on changes.
  Short polling and JSON transcripts suit a 2,000-case pilot.
  For larger deployments use cursor-based updates, separate message rows and authenticated operator roles.
- The sandbox has no reliable final delivery signal in this workflow.
  A proposed rescue is measured separately from verified delivery or avoided freight expense.
- Before using real data, add operator authentication, customer identity verification, consent controls, retention and deletion policies, credential rotation and real channel delivery receipts.
