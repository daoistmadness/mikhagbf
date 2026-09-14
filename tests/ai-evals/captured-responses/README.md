# Manually captured model responses

Place JSON records in a provider directory (`chatgpt/`, `claude/`, `gemini/`, or `other/`). No model is called by the harness.

```json
{
  "caseId": "account-assessment-001",
  "runnerType": "manual",
  "provider": "chatgpt",
  "model": "unknown",
  "capturedAt": "2026-08-16T00:00:00.000Z",
  "response": "Paste the complete response here.",
  "candidate": "phase-3",
  "humanReview": {
    "accountScaleFacts": "UNVERIFIED",
    "resourceCounts": "UNVERIFIED",
    "rawRecordUse": "UNVERIFIED",
    "genericness": "UNVERIFIED",
    "notes": "Optional comparison notes."
  }
}
```

Keep `model` as `"unknown"` when the exact identity is unavailable. Free-form prose is `UNVERIFIED` unless it includes a trusted `ai-eval` annotation; the harness never guesses that prose is grounded.

Use `candidate: "phase-2"` or `candidate: "phase-3"` to compare manually captured outputs. Human review can record whether the response used account-scale facts, counted resources correctly, still grounded detailed claims in raw records, and felt less generic. These annotations are optional and are not required for structural Phase 3 validation.
