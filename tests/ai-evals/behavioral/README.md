# Manual Behavioral A/B Evaluation

This packet compares two blinded prompt variants. Do not inspect `mappings/`, `freeze.json`, prompt sizes, or the unblinded report until reviews are complete.

## Manual execution

1. Open a fresh general-purpose AI chat.
2. Paste one `prompts/<case>-A.md` file exactly, without adding repository or A/B context.
3. Save the complete response as JSON under `answers/<provider>/<case>/A-run-01.json`.
4. Start a fresh chat/context where practical.
5. Paste the matching B prompt exactly and save `B-run-01.json`.
6. Do not tell the model this is an A/B test.
7. Review both answers using `packets/<case>-run-01.md` and copy the JSON template from `templates/reviews/` into `reviews/`.
8. Set `completed` to true only after filling every field. Do not inspect the mapping first.
9. Run `bun run eval:behavioral:check`, then `bun run eval:behavioral:report` to unblind and aggregate.

Use `model: "unknown"` when exact model identity is unavailable. Multiple runs are supported by changing `runId` and filenames, for example `run-02`.

The default Bun unit suite uses tracked source constants and synthetic fixtures. It does not depend on ignored freeze, answer, review, or result files; run `bun run eval:behavioral:check` when the local manual evaluation packet is available.

Human review is authoritative for tactical quality, strategy, usefulness, and prioritization. Structured annotations, when present, enable deterministic grounding checks; arbitrary prose remains UNVERIFIED rather than guessed.

This small manual sample is not statistically significant. It is a pre-production regression screen for obvious grounding, task-schema, evidence-loss, genericness, and acquisition failures.

## Predeclared promotion gate

- New critical optimized failures: 0.
- Optimized is preferred or equivalent in at least 80% of evaluable comparisons.
- No task mode has a systematic regression (baseline is preferred in at least two reviews and more often than optimized within that mode).
- The current-progression and future-acquisition task-specific checks both pass.
- Every selected case has at least one completed review.

Until all conditions pass, the report outcome is `NEEDS_REVISION` or `INSUFFICIENT_BEHAVIORAL_EVIDENCE`. Even `READY_FOR_PRODUCTION_INTEGRATION` authorizes no production change.
