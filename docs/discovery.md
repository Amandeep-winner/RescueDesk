# Dellivery NDR pilot

## Decision and users

Start with cash-on-delivery shipments that fail their first attempt.
The customer needs a clear way to change a delivery without waiting for a call.
The 40-person Gurugram desk needs to see who still needs help, take over a case, and explain a booking to dispatch.
The courier needs one verified instruction on the next run.
Brand teams need a credible estimate of incremental savings.

Today the desk works from a spreadsheet, calls customers manually and reaches about 35%, sometimes after the return decision.
About 18% of COD shipments fail on the first attempt.
That first-attempt failure rate and the pilot brands' 31% RTO baseline have different denominators.
Confirm the baseline cohort with operations before comparing results.

## Scope

The pilot pack has 757 unreachable customers, 270 later-delivery requests, 462 address issues, 266 refusals and 245 cash problems.
The first three groups cover 1,489 of 2,000 events, so slot and address correction come first.
Poll the paginated feed because the kickoff identified missing webhook events.
Offer a change in the customer's language, validate it, read it back, and require confirmation before writing.
If there is silence, send one reminder at 30 minutes and route to the desk after another 30 minutes.
These intervals are pilot assumptions for the desk lead to validate.
Stop requests supersede takeover and trigger opt-out.

The sandbox handles payment links.
Exclude collecting payment credentials, making commercial promises, outbound calls and changing routing policy.
The web chat simulates the customer channel.
Real WhatsApp consent, delivery receipts and courier completion events are rollout dependencies.

## Measurement

| Metric | Definition and target |
| --- | --- |
| Outreach | First outbound message within 30 minutes of attempted_at for every eligible new NDR, separating historic backfill |
| Contact | Unique NDRs with an inbound reply divided by contacted attempts, compared with the desk's 35% reach |
| RTO | Final returns divided by eligible pilot shipments in the same mature cohort as the baseline, from 31% to below 24% in four weeks |
| Reattempt success | Delivered reattempts divided by completed reattempts, above 70% |
| Resolution time | Median elapsed time from failed attempt to resolution under two hours, with unresolved cases reported separately |
| Cost | Total incremental channel, model, infrastructure and desk expense divided by incremental delivered shipments, review above ₹10 |

The desk separately shows case-open to resolution time and provisional rescues.
A confirmed address change or new slot is an intermediate outcome.
The client estimates ₹150 to ₹200 per return, so 100 incremental avoided returns would represent ₹15,000 to ₹20,000 gross freight savings before pilot costs.

## Week one and incident response

Randomize eligible orders within brand and failure reason between the manual process and the pilot.
Track response latency, overdue cases, repeat attempts, language-specific errors and operator minutes daily.
Keep the manual fallback available and review a sample of confirmations with couriers.
Pause rollout on a duplicate booking or any post-opt-out contact.

For an incorrect booking, acknowledge the impact, stop automation for the case and compare the customer's latest consent, IST slot and TMS timeline.
Escalate to dispatch for a manual correction because the sandbox has no cancellation endpoint.
Notify the customer only when permitted, inspect related cases, add a regression test and report the verified correction to the desk lead.
