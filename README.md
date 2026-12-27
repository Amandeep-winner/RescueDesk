# RescueDesk

## [▶ Open the live RescueDesk demo ↗](https://rescuedesk.rescuedesk.workers.dev/)

> [!TIP]
> **Judges can try the full workflow without a login.**
> Open **New demo**, choose **Customer unreachable**, then select **Start conversation** and **Customer chat**.
> Send `Tomorrow evening` (or `Day after tomorrow evening` if tomorrow is Sunday), check the proposed date, and reply `Yes`.
> Switch back to the desk to see the confirmed TMS action under **Activity**.

[Architecture](ARCHITECTURE.md) · [Discovery](docs/discovery.md) · [Release plan](docs/plan.md)

RescueDesk helps Dellivery's operations desk recover failed cash-on-delivery shipments.
Customers can request another attempt, repair an address, request a prepaid link, return a shipment or opt out.
A TypeScript agent checks the request and writes the confirmed change to the hackathon TMS.

## Try it in a private window

**Test logins** are unnecessary.
The public desk and mobile chat share an isolated sandbox with fictional shipments.
Use fictional messages and addresses because other visitors can see demo transcripts.

1. Select **New demo**, choose a reason and language, then select **Start conversation**.
2. Open **Customer chat** in the selected case.
   For an unreachable customer, send `Kal shaam ko bhej do` and check the absolute date.
   If tomorrow is Sunday, use `parso subah`.
3. Change the slot before confirming, then send `Haan`.
   Return to the desk to inspect the activity and confirmed TMS status.
4. Start another demo and select **Take over**.
   Send a customer message and reply from the desk.
   Send `STOP` in the customer chat to opt out even during takeover.

For a Tamil address demo, send `முகவரி தவறு. Flat 13, North Road, Library அருகில், பின்கோடு 56003`, then `560038`, then `ஆம், சரி`.
The first PIN is intentionally too short.
Older cases can be waiting for a human after the one-reminder window.
Use a fresh demo for an unattended session.

## Desk shortcuts

Hover over a control or focus it with the keyboard for a short explanation.
Select a metric to filter the queue or open the detailed report.
Press `/` to search, Enter to open the first match, the up and down arrows to change cases, `N` for a demo, `M` for metrics and `?` for shortcuts.
Animations follow the device's reduced-motion preference.
Unchanged inbox requests use conditional HTTP responses to preserve focus and avoid transferring the queue again.

## Setup

Use Node.js 24, npm and an internet connection.
The [sandbox API](https://d2fx6o52qv8n2b.cloudfront.net/) issues an isolated key for each tenant.

```sh
npm ci
node -e "fetch('https://d2fx6o52qv8n2b.cloudfront.net/v1/sandbox/tenants',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'RescueDesk local'})}).then(r=>r.json()).then(x=>{if(!x.api_key)throw Error('Tenant unavailable');require('fs').writeFileSync('.dev.vars','TMS_API_KEY='+x.api_key,{flag:'wx'})})"
npm run dev
```

Alternatively copy [.env.example](.env.example) to `.dev.vars` and supply your own sandbox key.
Wrangler prints the local URL, normally http://localhost:8787.
Open the desk to start ingestion.
The first sweep takes several minutes for approximately 40 pages.

| Configuration | Purpose |
| --- | --- |
| TMS_API_KEY | Private server-side key for the public demonstration tenant |
| EVAL_ENABLED | Set to the string true in wrangler.jsonc to enable the exact evaluation routes |
| FOLLOWUP_SECONDS | Optional time between outreach, reminder and handoff, default 1800 seconds |
| DESK | SQLite-backed Durable Object namespace provisioned by Wrangler |

## Verification

```sh
npm run lint
npm run check
npm test
npm run build
npm run eval
node scripts/browser.mjs http://127.0.0.1:8787
node scripts/navigation.mjs http://127.0.0.1:8787
node scripts/smoke.mjs http://127.0.0.1:8787
```

The offline replay requires the organizer's `datasets/sample_conversations.jsonl` file.
It is skipped when the private pack is absent.
Place the file at that path to reproduce the result.
The browser test needs Chrome and creates a fresh fictional demo.
The smoke test creates a separate QA tenant and performs real sandbox writes.
Only run it against a deployment you control.

**Pilot result on 27 December 2026** was 300/300 offline matches across 94 English, 88 Hinglish, 69 Hindi and 49 Tamil samples.
This measures labeled outcomes, specified fields, invalid PIN rejection, write counts and, for silence, the timer decision function.
It uses a Monday clock and a stub for serviceable PINs.
There are 130 unique customer-turn sequences, so this is an in-sample check.
It does not measure generalization, actual delivery success or financial savings.

## Live evaluation contract

Use a separate evaluator tenant.
The public demo key is reserved for the desk.

| Method | Route | JSON request | JSON response |
| --- | --- | --- | --- |
| POST | `/api/eval/conversations` | `{"awb":"...","tms_api_key":"..."}` | `{"conversation_id":"...","messages":[{"text":"..."}]}` |
| POST | `/api/eval/conversations/{id}/messages` | `{"text":"..."}` | `{"messages":[{"text":"..."}]}` |

Use the returned conversation ID unchanged.
The turn awaits any TMS write attempt before returning.
Unverified effects stay pending for recovery.
The immediate opt-out acknowledgment is the last outbound message.

## Feature status

| Area | Status |
| --- | --- |
| Discovery, feed, retries, per-key limits and deduplicated writes | Implemented |
| Five openings, four languages, confirmations and corrections | Implemented with local intent classification, typed rules and templates |
| Address serviceability, Hindi and Tamil scripts | Implemented |
| One reminder and operator handoff | Implemented using alarms, checked with a shortened local interval |
| Live inbox, filters, customer chat, takeover, activity and metrics | Implemented |
| Safety | STOP suppression, controlled responses, no external model prompts or raw message logging |
| Brand policy | Code configuration in src/policy.ts for tone, permitted languages and actions |
| Evaluation and cost | Offline replay and variable channel/model cost per provisional rescue |
| Outbound voice, real WhatsApp delivery and production operator authentication | Outside this sandbox pilot |

The chat uses local inference and simulated transport with zero metered AI or messaging cost.
The desk excludes hosting, labor and real provider charges from this figure.
Link sent means the TMS returned a pending prepaid state.
Only verified reattempt and address updates count as provisional rescues.

## Deployment

Use your own Cloudflare account and choose a unique Worker name in wrangler.jsonc.
Run these commands for the initial deployment, entering the key only at Wrangler's secret prompt.

```sh
npx wrangler login
npm run deploy
npx wrangler secret put TMS_API_KEY
```

For subsequent releases run the checks, deploy, then run both browser and smoke scripts against your HTTPS URL.
Verify `/api/health` and a working demo without a login.
The submitted deployment should remain active through 31 January 2027.

## AI usage log

| Phase | Assistance | Verification |
| --- | --- | --- |
| Discovery and planning | OpenAI Codex reviewed the brief, kickoff and local pilot distribution | Checked against the supplied materials and sandbox contract |
| Implementation | Codex generated and edited the TypeScript agent, client, Worker, browser UI, tests and documentation | Type checking, Vitest, sandbox reads and writes, and private Chrome testing |
| Debugging | Codex traced Worker redirect handling, pending payment status, synthetic contact collisions and negated requests | Replayed failures and added regression checks |

The running application uses no third-party LLM.
The small local classifier uses authored examples.
Pilot labels are used only by the evaluation harness.
