# Captured answers

Store one JSON object per answer. Example shape:

```json
{
  "caseId": "stress-account-assessment-001",
  "variant": "A",
  "runId": "run-01",
  "provider": "chatgpt",
  "model": "unknown",
  "runnerType": "manual",
  "capturedAt": "2026-01-01T00:00:00.000Z",
  "response": "complete response text"
}
```

Do not invent model names. Store additional runs under the same provider/case directory with a distinct runId.
