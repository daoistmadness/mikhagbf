# AI evaluation harness

This directory measures the current production prompt/export contract without calling any model API. Fixtures are synthetic and sanitized; they are not production account copies. Small fixtures target correctness, while `production-scale-account.ts` deterministically generates the large-account stress baseline.

## Commands

- `bun run eval:generate` writes exact prompts produced by `app/lib/prompt-builder.ts`.
- `bun run eval:baseline` writes structural metrics and the identical-candidate comparison baseline.
- `bun run eval:check` validates cases, structural invariants, synthetic evaluator expectations, and manually captured response metadata.
- `bun run eval:report` writes the Markdown baseline report.
- `bun run eval:compare:phase-1a` generates the evaluation-only Phase 1A candidate prompts and comparison report.
- `bun run eval:compare:phase-2` generates Phase 1A-projected prompts with deterministic, versioned task-specific response contracts.
- `bun run eval:compare:phase-3` adds a task-aware deterministic `summary-v1` block while preserving the Phase 2 raw account projection.
- `bun run eval:field-semantics` validates and reports the evaluation-only `field-semantics-v1` omission contract.
- `bun run eval:compare:phase-4b` generates and validates the narrow sparse candidate against Phase 3 semantic state.
- `bun run eval:task-evidence` audits task/scope evidence requirements, reference closure, and Phase 4B dataset byte composition without changing prompts.
- `bun run eval:compare:phase-5b` generates the evaluation-only current-account progression evidence projection.
- `bun run eval:behavioral:generate` freezes `optimized-v1` and creates deterministic blinded manual A/B prompts, templates, and reviewer packets.
- `bun run eval:behavioral:check` validates the freeze, exact prompts, captured-answer metadata, completed reviews, and all prior structural gates.
- `bun run eval:behavioral:report` unblinds completed reviews and applies the predeclared production-promotion gate; it never promotes production.
- `bun run eval` regenerates the baseline and all evaluation candidates through Phase 4B, then refreshes the Phase 5A audit.

Token counts use `ceil(UTF-8 prompt bytes / 4)` and are always labeled approximate. They are not provider tokenizer results.

## Deterministic and subjective boundaries

Deterministic checks cover bytes, record counts, schema version, policy-required entity presence and exact record preservation, variant ID/name/version identity, tracked progression values including null/zero/missing distinctions, exact grids and canonical slots, exact teams and linked grids, and annotated `CURRENT`/`CHANGE`/`FUTURE` claims.

Recommendation quality, tactical usefulness, prioritization, completeness, and genericness require human review. Free-form captured responses without explicit annotations remain `UNVERIFIED`; this harness intentionally does not implement a broad natural-language parser.

## Phase 1A use

Supply a candidate export to `compareAccountExports` or `buildComparisonMetrics`. Removal eligibility comes from each case's projection policy (`required`, `optional`, or `forbidden`) and defaults to `required`. Optional records may be removed but may not be mutated when retained. Any record referenced by a retained team or grid becomes required. Production filtering is intentionally outside this harness.

Phase 1A artifacts live under `candidates/phase-1a/`; they do not overwrite the full-export baselines and are not used by the runtime application.

## Phase 2 use

Every evaluation case declares one of four explicit task modes: account assessment, team build, grid review, or progression review. `task-modes.ts` keeps the mode description, projection-policy intent, versioned response-contract prose, and machine-readable required/optional/forbidden metadata together without merging those concepts into one flag. Candidate generation composes the unchanged Phase 1A account projection with the selected response contract; there is no model call or intent classifier.

Structured captured responses may include an `ai-task-eval` annotation for deterministic section coverage. Unannotated prose remains `UNVERIFIED` and requires human review. Phase 2 artifacts live under `candidates/phase-2/` and remain evaluation-only.

## Phase 3 use

`derived-summary.ts` computes versioned, provenance-labeled factual orientation from the exact Phase 2 raw candidate. Summary policies are independent from task mode, raw-record projection, and response contracts. Each Phase 3 prompt contains both a compact `derived_summary` JSON object and the unchanged raw account JSON. Summary consistency, deterministic serialization, raw preservation, prior structural invariants, and task contracts are acceptance gates. Phase 3 artifacts live under `candidates/phase-3/` and remain evaluation-only.

## Phase 4A use

`field-semantics/contract.ts` discovers normalized paths from sanitized full exports, Phase 3 derived summaries, and a serializer-branch boundary fixture. Every path is classified, and the fallback is always preserve. A future sparse export may reconstruct a value only for an exact path/value predicate allowlisted by `field-semantics-v1`; missing does not globally mean default.

Generic falsy compaction is forbidden. Never use `if (!value) delete record[field]`, a JSON replacer based on `value || undefined`, or an equivalent helper because it merges `0`, `false`, `""`, `null`, and missing. Numeric progression, ownership/obtained state, copy counts, references, positional arrays, and canonical slot indices are explicitly unsafe. Phase 4A artifacts live under `candidates/phase-4a/`; no sparse candidate or production serializer change exists in this phase.

## Phase 4B use

`projections/phase-4b.ts` consumes the exact `field-semantics-v1` omission contract, preserves unknown paths, records every omitted member, and deterministically rehydrates sparse raw data for semantic comparison with Phase 3. It adds a compact sparse-semantics instruction while leaving `summary-v1` and each task response contract unchanged. Artifacts live under `candidates/phase-4b/` and remain evaluation-only.

## Phase 5A use

Phase 5A is an audit-only `task-evidence-v1` contract. Every generated case declares a deterministic evidence scope; an additional audit-only acquisition case proves that current-account progression and future-acquisition progression can require different evidence without changing the 18 prompt artifacts. The dependency graph follows stable team → character/grid and grid → weapon/summon references. Classifications marked optional or summary-sufficient are future projection candidates, not behavioral-safety claims.

## Phase 5B use

Phase 5B applies one selected `task-evidence-v1` permission after Phase 4B sparse serialization: `progression_review + current_account` may omit unowned character rows classified `optional_candidate`, except stable-ID reference or authority-conflict promotions. Other modes and `future_acquisition` are byte-identical to Phase 4B. The Phase 3 summary and every non-character raw section remain unchanged. Phase 5B remains evaluation-only.

## Phase 6A use

Phase 6A freezes the current composition as `optimized-v1`, pairs it with `baseline-full-v1`, and creates a deterministic ten-case blinded manual evaluation packet under `behavioral/`. Exact model prompts contain no evaluation metadata; the A/B mapping and prompt-size metrics remain separate until report generation. Arbitrary real-model prose is captured manually and remains `UNVERIFIED` where deterministic annotations are absent. Subjective tactical quality stays human-reviewed. A passing report yields only `READY_FOR_PRODUCTION_INTEGRATION`; production integration still requires a separate explicitly authorized phase.

Phase 6B validates captured A/B pairs, preserves the frozen hashes, unblinds completed reviews only during reporting, and writes both `behavioral/report.md` and `behavioral/result.json`. Results include per-dimension, per-task, per-provider, run-level, and case-level aggregation. Completed evidence is hash-indexed in `behavioral/report/finalized-evidence.json`; existing included records cannot be edited or removed, while distinct later run identifiers may be appended. Missing or unclear required evidence keeps the outcome `INSUFFICIENT_BEHAVIORAL_EVIDENCE`.
