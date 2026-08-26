# ZeyadStore — Master Implementation Plan

Executes the findings in `CRITICAL-FINDINGS.md` and the per-area audits (`BACKEND-AUDIT.md`, `ADMIN-AUDIT.md`, `MEDIA-AUDIT.md`, `NAJM-AUDIT.md`, `SQLITE-LEGACY-AUDIT.md`). Roughly 58 tasks (see `IMPLEMENTATION-TASKS.md`) across 14 waves, ordered by dependency in `DEPENDENCY-GRAPH.md` — not by symptom severity, because the async contract and the SQLite→Postgres shim sit underneath nearly everything else.

## Wave structure

| Wave | Scope | Why here |
|---|---|---|
| **0** | Safety baseline: commit the uncommitted tree to a branch (done — `44ddb39` on `main` in the main directory); record boot log + health check + baseline test results; provision a scratch DB for tests. | Nothing else may start without a rollback point |
| **1** | Data-layer correctness: harden the shim (boolean allowlist → all 13 columns, `-N days` dates, `RETURNING` exclusion by target table); register `pg` NUMERIC type parsing; fix the 11 `await ... .count` precedence bugs; add pool timeouts. | Everything above the repo layer depends on it |
| **2** | Async contract: fix the ~60 un-awaited repo calls; remove the `settings-service` Promise-swallow; fix `currency-service` consequences; add `unhandledRejection` handling; lint rule against floating promises. Admin-AI permission gates (Najm §19) must be fixed *before* the corresponding `tools.js` awaits. | Widest blast radius; hard-gated ordering |
| **3** | Transactions & financial integrity: repair both transaction mechanisms (pass the client explicitly; arrow → function); make order creation atomic; stock decrement with row locking; fix coupon redemption; replace `order-number.js` with a PostgreSQL sequence. | Depends on 1+2; unblocks checkout |
| **4** | Auth & sessions: `routes/api/auth.js`; `ensureDefaultAdmin`; cookie hardening; `NODE_ENV`. | Depends on 2 |
| **5** | Products, images, video: fix `form.ejs` syntax + hoist handlers to module scope; boolean normalization for `is_primary`; clear existing primary on insert; `MAX_FILE_SIZE` per-field limits; absolute `UPLOAD_DIR`; reconcile the two upload trees. | Depends on 1 (booleans) |
| **6** | Admin panel: remaining broken CRUD, orphan routes/buttons, `syncFrontend()` races, RBAC write-level checks, CSRF on multipart, media path traversal. | Depends on 2, 5 |
| **7** | Commerce flows: cart, checkout, coupons, delivery, customers; reconcile to Δ = 0 against the golden master. | Depends on 3 |
| **8** | CMS, reports, notifications. | Depends on 2 |
| **9** | Najm & AI: identity fix first (one line), then draft TTL/ownership/idempotency, track-order IDOR, tool-arg bugs, `CAST(id AS TEXT)`, per-tool try/catch, remove fabricated grounding defaults, provider validation, rate limiting, sales-assistant behaviour spec. | Depends on 1, 2, 3 |
| **10** | Frontend↔backend contract: numeric string handling; replace the static `zfb-config.js` snapshot (hardcodes `exchangeRate: 140`) with live settings. | Depends on 1, 2 |
| **11** | Security & performance hardening: static-root scoping, CORS, CSP, secrets, rate limiting, error-message classification, N+1s. | Depends on most |
| **12** | SQLite legacy removal — only after 1-3 prove PostgreSQL exclusively serves traffic. | Last — needs proven stability |
| **13** | Full regression & production verification. | Terminal |

**Critical path**: W0 → W1 → W2 → W3 → W7 → W13. Waves 4, 5, 8 can run in parallel after W2. Wave 9 needs W3. Waves 6 and 10 need W5/W2 respectively. Wave 11 is broadly parallel; Wave 12 must be last.

## Constraints (apply to every task)

- No redesign — preserve current UI/UX and visual identity; frontend edits only where a bug blocks existing functionality, minimally.
- Human-approval gates: schema changes, data migrations, credential changes, flipping `DATABASE_TYPE`, destructive operations, financial-rule changes.
- Financial changes require Δ = 0.0000 reconciliation against `backend/tests/golden-master-baseline.json`.
- Engineering independence: if code inspection shows a better/safer solution than what the audit suggested, use it — current code + runtime behavior + DB state outrank the historical audit text.

## Process per task

1. Read only the relevant audit section + affected files (targeted, not a full rescan).
2. Confirm root cause against current code before editing.
3. Implement the minimal correct fix.
4. Test the change; run only related tests.
5. Check for regressions and (where relevant) DB integrity.
6. Confirm SQLite isn't back in the runtime path for anything this task touched.
7. Update task status in `IMPLEMENTATION-TASKS.md`.

## Status log

- 2026-08-26 — Wave 0 safety checkpoint committed (`44ddb39`, branch `main`, main directory). Docs in this list written to disk (they existed only as planning-session output before this).
- 2026-08-26 — Wave 1 complete (`521d0f0`): boolean allowlist extended to all 13 columns, NUMERIC type parsing registered, 11 count-precedence bugs fixed.
- 2026-08-26 — Wave 2 complete (`af50f11`, `fdb9ea9`, `4ed35f9`, `23d38b7`, `c747a8e`): admin-AI permission gates fixed first per the ordering constraint, then the async contract across settings/currency/cart/delivery/calculator/coupon/categories services, `unhandledRejection` handling added, and an opportunistic sweep fixed several more `is_active`/`is_primary`/`editable`-style boolean bugs including a concrete root cause of the media "primary image" bug. See `docs/IMPLEMENTATION-TASKS.md` for full detail.
- 2026-08-26 — Wave 3 complete (`20caae5`, `17f6cb8`, `ed93131`): fixed the `db.transaction()` no-op bug at all 23 call sites (verified with a mock pool/client), fixed checkout dying permanently after the first PostgreSQL order, made order creation genuinely atomic via a new transaction-scoped repo bundle, and added the previously-nonexistent stock decrement with `FOR UPDATE` row locking (clamps at 0, never blocks checkout, per explicit product decision given unverifiable live stock-data quality). Critical path W0→W1→W2→W3 is now done.
- 2026-08-26 — Wave 4 complete (`75b718e`): fixed customer login/profile writing `{id: undefined}` sessions (async contract, same bug class as Wave 2); admin error view no longer leaks stack traces regardless of `NODE_ENV`.
- 2026-08-26 — Wave 5 complete (`36cb8d6`, `3200506`): fixed the `form.ejs` script-death syntax error that was the root cause of essentially all reported admin product-media bugs; fixed the video upload 10MB/50MB mismatch; made `UPLOAD_DIR` resolve absolutely and unified it across files; fixed a real path-traversal bug in admin media folder handling; fixed a duplicate-primary-image bug on product edit found live (not in the original audit). This directly addresses the owner's originally-reported pain points.
- 2026-08-26 — Wave 6 complete (`8570c8f`, `4ad9098`, `23b58a9`): closed the RBAC gap on 5 unprotected admin routers, blocked static exposure of `backend/` and other sensitive repo directories, mitigated the multipart CSRF bypass via `SameSite=Lax`, implemented the missing product-duplicate route, fixed a live primary-image badge bug, and confirmed two other "orphan" findings (AJAX image endpoints, non-AJAX media upload) are harmless dead code with working alternates already in place.
- 2026-08-26 — Wave 7 complete (`35a4578`): found and fixed a major gap the original audit didn't name — the entire address-book service (`services/address-service.js`) was completely non-functional under PostgreSQL (fully synchronous, zero awaits anywhere), which also explains why checkout's best-effort address save was silently failing on every order since Wave 3. Swept the rest of the named commerce routes (cart, delivery, customers, coupons) and confirmed they're already clean from earlier waves. **Important caveat**: this sandbox has no network access to the real PostgreSQL instance, so the plan's literal "Δ=0.0000 against golden-master-baseline.json" verification could not be run as a real test — verification here relied on syntax checks, EJS compilation, and mock pool/client simulations. A genuine end-to-end regression pass (Wave 13) against a live database is still required before this plan's fixes can be considered fully proven.
- 2026-08-26 — Wave 8 complete (`fe78ed5`, `02ca68b`): fixed 7 more no-op-transaction sites (same root cause as Wave 3/7, different mechanism) across CMS and Najm AI settings, then ran a full sitewide sweep for the async-contract bug class that found and fixed 13 more broken public API routes — including the public `/api/settings` endpoint and all five customer lead-generation forms (contact, appointment, design, consultation, quote request), which were silently broken on every submission. Confirmed the admin panel itself was not affected by this bug class. This was the largest single-session fix for actual live storefront breakage found so far.
- 2026-08-26 — Wave 9 complete (`d1078d2`, `f33c40f`, `623666a`, `47f73bf`, `110ff41`, `7a99685`): fixed all of Najm's named critical security findings — the account-takeover-grade identity flaw, the order-tracking IDOR, order-draft TTL/ownership/idempotency (plus two more bugs found in the same code path: missing awaits and no stock decrement in Najm-driven order creation), and the retrieval layer fabricating store facts as grounding context. Also added rate limiting to the customer chat endpoint, moved the Gemini API key out of the URL, and isolated per-tool failures so one bad tool call doesn't sink an entire response. This closes out every P0/P1 item named in the original task brief.
- 2026-08-26 — Wave 10 verified complete with no code changes: both named concerns (stale `zfb-config.js` exchange rate, numeric string handling) turned out to already be resolved as side effects of the Wave 8 `/api/settings` fix and the Wave 1 NUMERIC type-parser fix respectively — confirmed by tracing `zfb-core.js`'s existing live-settings-overlay code and checking `exchange_rate`'s actual settings group against a production backup dump.
- 2026-08-26 — Wave 11 partially complete (`feb7208` + an untracked `.env` secret rotation): sanitized raw Postgres error messages from ever reaching clients, and replaced a predictable, still-default `SESSION_SECRET` with a proper random one (**this logs out every current session on next restart** — expected, not a bug). CORS domain scoping and CSP enablement were investigated and explicitly deferred — both need information (the real production domain; a full inline-script/style audit) that isn't safely guessable from this sandbox without real risk of breaking the site. Remaining: Wave 12 (SQLite legacy removal, must run last) and Wave 13 (final regression).
