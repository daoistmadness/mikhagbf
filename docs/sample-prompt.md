## Start a Spec-Driven Session

Read these files before doing anything:
- PROJECT_CONTEXT.md
- SKILL.md
- Load the relevant sub-skill for this task (see SKILL.md loading order map)

---

### Task
[Describe what you want to build in 1-2 sentences]

---

### Step 1 — Write the spec
Create specs/<feature-name>.md with this structure:

## Goal
One sentence.

## Files to Create or Modify
- explicit list of paths

## Input / Output Shape (for API tasks)
Request and response shapes with field names and types.

## Acceptance Criteria
- bullet list of verifiable behaviors

## Out of Scope
- explicit list of what this task does not cover

Do not write any code. Output the spec file content here first.
Wait for confirmation before creating the file.

---

### Step 2 — Confirm
I will review the spec and either confirm or request changes.
Do not proceed to implementation until I explicitly say "confirmed".

---

### Step 3 — Implement
After confirmation:
- Implement only what the spec describes
- Touch only the files listed in the spec
- Follow all rules in SKILL.md and the loaded sub-skill

---

### Step 4 — Verify
Run the relevant verification commands:
- bun run check
- bun run test
- bun run build (for schema or API changes)
- git diff --check

Report results. Do not claim success unless verification actually ran.

---

### Step 5 — Update docs
After verification passes:
- Update PROJECT_CONTEXT.md if project state changed
- Update DESIGN.md if an architectural decision was made
- Update CHANGELOG.md with a versioned entry
- Update docs/API.md if an endpoint was added or changed
- If no docs need updating, say explicitly:
  "Documentation impact: no doc changes required"

Then move or archive specs/<feature-name>.md.