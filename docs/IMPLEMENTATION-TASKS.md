# Implementation Tasks

Per the plan's token-efficiency rule, full per-task detail (Task ID · Title · Objective · Current Problem · Root Cause · Affected Files · Affected Systems · Dependencies · Implementation Strategy · Expected Behavior · Tests Required · Regression Risks · Risk Level · Rollback Strategy · Definition of Done) is written **wave-by-wave, just before that wave executes**, not all up front — this file is appended to as work proceeds instead of pre-generating ~58 task specs that would need re-reading later. See `MASTER-IMPLEMENTATION-PLAN.md` for the wave summary and `DEPENDENCY-GRAPH.md` for ordering.

## Wave 0 — Safety baseline

### W0-T1: Commit uncommitted tree
- **Status**: DONE
- **Objective**: Establish a rollback point before any code changes.
- **Root cause of the risk**: ~325 files of PostgreSQL/Najm migration work sat uncommitted on an unborn `main` branch in the main directory.
- **Affected files**: whole tree (`.gitignore` added excluding `node_modules/`, `.env`, `backend/db/backups/`, `backend/db/pg_shadow_data/`).
- **Implementation**: `git add -A` with excludes, verified `.env` not staged, committed as `44ddb39`.
- **Definition of done**: `git log` shows the checkpoint commit; `.env` and secrets confirmed absent from the diff.

### W0-T2: Boot log + health check baseline
- **Status**: PENDING — do before Wave 1 edits land.

### W0-T3: Scratch DB for tests
- **Status**: PENDING — confirm `backend/tests/` DB target is not `zeyad_shadow` before running anything.

## Wave 1 — Data-layer correctness

- **W1-T1 (DONE)**: Extended the boolean column rewrite in `backend/repositories/postgres/postgres-base-repository.js` from a hardcoded 6-column list (one of which, `is_featured`, doesn't exist in the schema) to a `BOOLEAN_COLUMNS` array covering all 13 real boolean columns confirmed against `db/postgres-schema.sql` (`is_active, is_archived, is_default, is_primary, is_visible, is_confirmed, is_enabled, is_read, free_shipping, is_new, is_best_seller, requires_installation, editable`). Verified with `node -e "require(...)"`.
- **W1-T2 (DONE)**: Registered `pg.types.setTypeParser(1700, parseFloat)` in `backend/config/pg-database.js` (module load time, before any pool/query executes) so NUMERIC/DECIMAL columns — order totals, prices, coupon amounts, exchange rates — come back as JS numbers instead of strings. Confirmed no other production file constructs a `pg.Pool` outside this module (only test/tooling scripts require `pg` directly), so the global type registry patch covers all runtime queries.
- **W1-T3 (DONE)**: Fixed all 11 `await x.prepare(...).get(...).count` (and `.total`, `.c`) operator-precedence bugs across `auth-repo.js` (×2), `category-repo.js` (×2), `department-repo.js` (×3), `media-repo.js` (×1), `newsletter-repo.js` (×1), `product-repo.js` (×2) — rewritten to `(await x.prepare(...).get(...)).count` so the property read happens on the resolved row, not the pending Promise. Verified each file still parses with `node -e "require(...)"`.
- **W1-T4 (DONE, no change needed)**: `backend/config/pg-database.js` already sets `idleTimeoutMillis: 30000` and `connectionTimeoutMillis: 5000` on the Pool config.
- **W1-T5 (deferred)**: `-N days` date arithmetic and `RETURNING` clause handling beyond the boolean/count fixes — not exercised by any currently-known bug; revisit if Wave 3/7 testing surfaces a date or RETURNING-related defect.

**Not yet fixed (belongs to later waves, not Wave 1)**: `postgres-base-repository.js`'s `db.transaction(fn)` helper calls `fn.apply(txRepo, args)`, but every one of its 22 call sites across the postgres repos passes an arrow function, which ignores the `apply`-supplied `this` and keeps using the outer (pool-bound) `this` — confirmed by inspection, matches `CRITICAL-FINDINGS.md` #2b. This is Wave 3 (transactions & financial integrity) scope, which also depends on Wave 2 (async contract) per `DEPENDENCY-GRAPH.md` — not fixed in this pass.

## Later waves

Detailed specs for Waves 2-13 will be appended here immediately before each wave starts, following the same root-cause-first process documented in `MASTER-IMPLEMENTATION-PLAN.md`. Reference the relevant audit doc (`BACKEND-AUDIT.md`, `ADMIN-AUDIT.md`, `MEDIA-AUDIT.md`, `NAJM-AUDIT.md`, `SQLITE-LEGACY-AUDIT.md`) for the current known findings feeding each wave — do not re-derive them from scratch.
