---
name: local-tooling
description: >
  Read for local development tooling, `start-dev.sh`, Wrangler pages dev, Portless,
  agent-browser, Playwright `BASE_URL`, named localhost routing, local certificates,
  browser cleanup, and diagnostics around dev-server startup or shutdown.
---

## Stack / Context
- `./start-dev.sh` remains the baseline local workflow.
- `http://localhost:3000` remains the supported fallback.
- Portless and agent-browser are optional workstation tools, not repo dependencies.
- Verify current CLI help or official docs before using optional-tool commands.

## Patterns

### Baseline First
Rule: Start from the committed localhost workflow unless the task explicitly needs a named host or browser automation.
```bash
./start-dev.sh up
./start-dev.sh status
curl http://localhost:3000
./start-dev.sh down
```

### Optional Named Host
Rule: Use Portless only as an alias for the existing Wrangler server.
```bash
portless alias gbf-account-manager 3000
portless list
portless alias --remove gbf-account-manager
portless proxy stop
```

### Exploratory Browser Checks
Rule: Use agent-browser for inspection and smoke verification, not for committing browser state.
```bash
agent-browser open https://gbf-account-manager.localhost
agent-browser snapshot -i
agent-browser close
```

## Pitfalls

- NEVER treat Portless or agent-browser as required project dependencies because the repo keeps them optional.
- NEVER commit screenshots, browser profiles, downloaded binaries, certificates, cookies, PINs, or session state.
- NEVER assume a named host proves the app is healthy unless the underlying Wrangler process was verified.
- NEVER use real production or user credentials for browser automation without explicit authorization.
- NEVER silently change local trust, hosts, or certificates because those are manual workstation decisions.

## Constraints

- [ ] Preserve `./start-dev.sh` and direct localhost as the default workflow
- [ ] Keep Portless as an alias layer over the existing local server
- [ ] Close agent-browser sessions and remove stale Portless routes after use
- [ ] Store screenshots only in temporary or ignored locations
- [ ] Check current CLI help or official docs before using optional-tool commands

## Examples

```bash
./start-dev.sh up
portless alias gbf-account-manager 3000
agent-browser open https://gbf-account-manager.localhost
agent-browser snapshot -i
agent-browser close
```

---
<!-- Token budget: keep this file under 400 tokens total -->
<!-- Last updated: 2026-06-22 -->
<!-- Applies to: mikhagbf -->
