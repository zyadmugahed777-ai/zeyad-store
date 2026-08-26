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

Tasks to be detailed immediately before execution:
- W1-T1: Extend boolean column allowlist in `postgres-base-repository.js` from 6 to all 13 boolean columns; remove dead `is_featured` rule, confirm real column name.
- W1-T2: Register `pg.types.setTypeParser` for NUMERIC/DECIMAL OIDs so money values come back as JS numbers (or a documented decimal type), not strings.
- W1-T3: Fix the 11 `await x.get(...).count` precedence bugs (`await (x.get(...)).count`).
- W1-T4: Add pool connection timeouts to the `pg` Pool config.
- W1-T5: Audit `-N days` date arithmetic and `RETURNING` clause handling in the shim for correctness beyond the boolean/count fixes.

## Later waves

Detailed specs for Waves 2-13 will be appended here immediately before each wave starts, following the same root-cause-first process documented in `MASTER-IMPLEMENTATION-PLAN.md`. Reference the relevant audit doc (`BACKEND-AUDIT.md`, `ADMIN-AUDIT.md`, `MEDIA-AUDIT.md`, `NAJM-AUDIT.md`, `SQLITE-LEGACY-AUDIT.md`) for the current known findings feeding each wave — do not re-derive them from scratch.
