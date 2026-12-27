# RescueDesk release plan

1. Use the public Amandeep-winner/RescueDesk repository created after unlock.
   Keep the pilot pack, sandbox keys, local configuration and test output out of Git.
   Inspect staged changes, use descriptive Conventional Commits and push each commit immediately.
2. Verify the TMS client against an isolated sandbox tenant, including retry safety and pincode lookup.
3. Build one multilingual turn handler for both evaluation routes, web chat and offline replay.
4. Deploy the TypeScript Worker on Cloudflare with SQLite-backed Durable Objects for persisted conversations, rate limits and reminders.
5. Verify the live desk, human takeover and customer view in a private window and exercise both exact test hooks with a separate key.
6. Check the history for secrets, publish setup, environment examples, test access, feature status, AI usage, architecture and discovery notes.
7. Rehearse the wrong-reschedule scenario, scope and week-one metrics before locking submission links.
   Keep the deployment available through 31 January 2027.

Acceptance requires the live TMS effect, including exactly one booking after a lost response.
Prioritize mandatory features, native scripts and pincode serviceability over voice calls.
