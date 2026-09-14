import { evaluationCases } from '../cases/cases';
import { awakeningTypes, characterVersions, summonSeries, weaponSeries, weaponTypes } from '../../../schema';
import { evaluationFixtures } from '../fixtures/sanitized-accounts';
import { buildPhase1aCandidatePrompt } from '../projections/phase-1a';
import { buildPhase2CandidatePrompt } from '../projections/phase-2';
import { buildPhase3Candidate, buildPhase3CandidatePrompt } from '../projections/phase-3';
import { buildEvaluationPrompt, utf8Bytes } from '../harness';
import {
  analyzeFieldFrequencies,
  buildFieldSemanticsContract,
  detectAuthorityConflicts,
  discoverExportFieldInventory,
  FIELD_SEMANTICS_VERSION,
  type AuthorityConflict
} from './contract';
import { createFieldSemanticsBoundaryFixture } from './boundary-fixture';

export const PHASE_4A_METADATA = {
  candidate: 'phase-4a',
  analysis: 'field-semantics-and-omission-contract',
  fieldSemantics: FIELD_SEMANTICS_VERSION,
  sparseSerialization: false,
  fieldPruning: false,
  promptChanged: false,
  productionDefault: false
} as const;

export const PRE_PHASE_4_PROMPT_BYTES = {
  baseline: 277034,
  phase1a: 85994,
  phase2: 85644,
  phase3: 91073
} as const;

function findSchemaFixtureMismatches(accounts: Record<string, any>[]) {
  const mismatches = new Map<string, { path: string; value: string; reason: string }>();
  const record = (path: string, value: unknown, allowed: readonly string[]) => {
    if (value === null || allowed.includes(String(value))) return;
    const key = `${path}:${String(value)}`;
    mismatches.set(key, { path, value: String(value), reason: `Observed sanitized fixture value is outside the authoritative schema enum: ${allowed.join(', ')}.` });
  };
  for (const account of accounts) {
    for (const row of account.characters ?? []) {
      record('characters[].version', row.version, characterVersions);
      if (row.is_owned) record('characters[].awakening_type', row.awakening_type, awakeningTypes);
    }
    for (const row of account.weapons ?? []) {
      record('weapons[].type', row.type, weaponTypes);
      record('weapons[].series', row.series, weaponSeries);
      for (const copy of row.copies ?? []) record('weapons[].copies[].awakening_type', copy.awakening_type, awakeningTypes);
    }
    for (const row of account.summons ?? []) record('summons[].series', row.series, summonSeries);
  }
  return [...mismatches.values()].sort((a, b) => a.path.localeCompare(b.path) || a.value.localeCompare(b.value));
}

export function createAuthorityConflictFixture() {
  const fixture = structuredClone(evaluationFixtures['balanced-account']);
  const caim = fixture.characters.find((row: any) => row.name === 'Caim');
  if (!caim) throw new Error('Sanitized authority fixture requires Caim.');
  caim.is_owned = false;
  return fixture;
}

export function buildFieldSemanticsAudit() {
  const derivedSummarySources = evaluationCases.map((evalCase) => ({ derived_summary: buildPhase3Candidate(evalCase, evaluationFixtures[evalCase.fixture]).derivedSummary }));
  const sourceAccounts = [...Object.values(evaluationFixtures), createFieldSemanticsBoundaryFixture(), ...derivedSummarySources];
  const inventory = discoverExportFieldInventory(sourceAccounts);
  const contract = buildFieldSemanticsContract(sourceAccounts);
  const stressCase = evaluationCases.find((row) => row.id === 'stress-account-assessment-001');
  if (!stressCase) throw new Error('Missing stress account-assessment case.');
  const baseline = evaluationFixtures[stressCase.fixture];
  const phase3 = buildPhase3Candidate(stressCase, baseline);
  const frequencies = analyzeFieldFrequencies(phase3.rawAccount);
  const conflictFixture = createAuthorityConflictFixture();
  const authorityConflicts = detectAuthorityConflicts(conflictFixture);
  const promptBytes = {
    baseline: utf8Bytes(buildEvaluationPrompt(stressCase, baseline)),
    phase1a: utf8Bytes(buildPhase1aCandidatePrompt(stressCase, baseline)),
    phase2: utf8Bytes(buildPhase2CandidatePrompt(stressCase, baseline)),
    phase3: utf8Bytes(buildPhase3CandidatePrompt(stressCase, baseline))
  };
  const promptImmutabilityFailures = Object.entries(PRE_PHASE_4_PROMPT_BYTES).filter(([phase, expected]) => promptBytes[phase as keyof typeof promptBytes] !== expected);
  const safeRows = frequencies.filter((row) => row.omissionSafe);
  return {
    metadata: PHASE_4A_METADATA,
    inventory,
    contract,
    coverage: {
      discovered: inventory.length,
      classified: contract.fields.length,
      unclassified: inventory.filter((entry) => !contract.fields.some((field) => field.path === entry.path)).length,
      highRisk: contract.fields.filter((field) => field.risk === 'high').length,
      omissionSafe: contract.fields.filter((field) => field.omissionSafe).length,
      explicitlyUnsafe: contract.fields.filter((field) => !field.omissionSafe).length,
      preserveUnknown: contract.fields.filter((field) => !field.omissionSafe && field.evidence.startsWith('Conservative fallback')).length
    },
    stress: {
      caseId: stressCase.id,
      rawAccountBytes: utf8Bytes(JSON.stringify(phase3.rawAccount)),
      frequencies,
      theoreticalSafeOccurrences: safeRows.reduce((sum, row) => sum + row.occurrences, 0),
      theoreticalMemberBytes: safeRows.reduce((sum, row) => sum + row.memberBytes, 0)
    },
    authority: {
      fixture: 'sanitized synthetic Caim ownership/progression disagreement',
      conflicts: authorityConflicts
    },
    schemaFixtureMismatches: findSchemaFixtureMismatches(Object.values(evaluationFixtures)),
    previousPromptIntegrity: { expected: PRE_PHASE_4_PROMPT_BYTES, actual: promptBytes, failures: promptImmutabilityFailures.length }
  };
}

export function validateFieldSemanticsAudit(audit = buildFieldSemanticsAudit()): string[] {
  const errors: string[] = [];
  if (audit.coverage.unclassified !== 0) errors.push(`${audit.coverage.unclassified} exported paths are unclassified.`);
  if (audit.previousPromptIntegrity.failures !== 0) errors.push('An earlier prompt artifact changed byte size.');
  if (audit.authority.conflicts.length !== 1 || audit.authority.conflicts[0]?.name !== 'Caim') errors.push('The sanitized authority conflict was not reproduced deterministically.');
  const fields = new Map(audit.contract.fields.map((field) => [field.path, field]));
  for (const path of ['characters[].is_owned', 'characters[].level', 'weapons[].total_copies', 'weapons[].copies[].quantity', 'summons[].total_copies', 'eternals[].obtained', 'evokers[].obtained', 'teams[].characters[].slot_index']) {
    if (fields.get(path)?.omissionSafe !== false) errors.push(`${path} must remain explicitly unsafe.`);
  }
  for (const path of ['characters[].notes', 'characters[].is_favorite']) {
    if (fields.get(path)?.omissionSafe !== true) errors.push(`${path} lost its exact allowlisted equivalence.`);
  }
  for (const path of ['characters[].wiki_details', 'sandbox_zones[].boss_cleared', 'proud_quests[].cleared', 'recurring_tasks.daily[].status.is_completed', 'derived_summary.version']) {
    if (!fields.has(path)) errors.push(`Serializer/schema coverage path missing: ${path}.`);
  }
  return errors;
}

function displayMeaning(field: ReturnType<typeof buildFieldSemanticsAudit>['contract']['fields'][number]) {
  return [
    field.zeroMeaning ? `0=${field.zeroMeaning}` : null,
    field.falseMeaning ? `false=${field.falseMeaning}` : null,
    field.emptyStringMeaning ? `\"\"=${field.emptyStringMeaning}` : null,
    field.emptyArrayMeaning ? `[]=${field.emptyArrayMeaning}` : null,
    field.emptyObjectMeaning ? `{ }=${field.emptyObjectMeaning}` : null
  ].filter(Boolean).join('; ') || 'n/a';
}

function authorityReport(conflicts: AuthorityConflict[]) {
  if (conflicts.length === 0) return 'No reproducible cross-dataset conflict found.';
  return [
    `Conflict reproduced in a sanitized synthetic fixture (${conflicts.length} conflict${conflicts.length === 1 ? '' : 's'}):`,
    '',
    ...conflicts.map((row) => `- ${row.name}: character registry is_owned=${row.registryOwned}; ${row.domain} progression obtained=${row.progressionObtained}. The values are retained as separate domain facts; no global winner or fuzzy-name reconciliation is applied.`)
  ].join('\n');
}

export function renderFieldSemanticsReport(audit = buildFieldSemanticsAudit()): string {
  const matrix = audit.contract.fields.map((field) => `| \`${field.path}\` | ${field.valueTypes.join(' / ')} | ${field.missingMeaning} | ${field.nullMeaning ?? 'n/a'} | ${displayMeaning(field)} | ${field.omissionSafe ? `Yes (${field.omissionClass})` : 'No'} | ${field.risk} | ${field.evidence} |`).join('\n');
  const opportunity = audit.stress.frequencies.filter((row) => row.value !== 'nondefault' && (row.occurrences > 1 || row.memberBytes > 20)).slice(0, 30)
    .map((row) => `| \`${row.path}\` | ${row.value} | ${row.occurrences} | ${row.memberBytes} | ${row.omissionSafe ? 'Proven field-specific equivalence' : 'Preserve'} |`).join('\n');
  const safe = audit.contract.fields.filter((field) => field.omissionSafe).map((field) => `- \`${field.path}\`: ${field.omissionClass}; omission reconstructs ${field.omissionEquivalentTo}.`).join('\n');
  const pruningMatrix = audit.stress.frequencies.filter((row) => row.omissionSafe).map((row) => `| \`${row.path}\` (${row.value}) | ${row.occurrences} | ${row.memberBytes} | Low under exact v1 predicate | ${row.path.startsWith('characters') ? 'First allowlist' : 'Second allowlist / measure separately'} |`).join('\n');
  const unknown = audit.contract.fields.filter((field) => field.evidence.startsWith('Conservative fallback')).map((field) => `\`${field.path}\``).join(', ') || 'None';
  const prompt = audit.previousPromptIntegrity;
  return `# Phase 4A — Field Semantics Audit & Omission Contract

Evaluation-only analysis. This phase does not create a sparse candidate, prune a field, alter serialization, or change any production prompt.

## Field Inventory

- Contract: \`${audit.contract.version}\`
- AI-exported paths discovered: ${audit.coverage.discovered}
- Paths classified: ${audit.coverage.classified}
- Paths unclassified: ${audit.coverage.unclassified}
- High-risk paths: ${audit.coverage.highRisk}
- Proven omission-safe paths: ${audit.coverage.omissionSafe}
- Explicitly unsafe paths: ${audit.coverage.explicitlyUnsafe}
- Conservative preserve/unknown paths: ${audit.coverage.preserveUnknown}

Inventory is discovered from all deterministic sanitized full-export fixtures. Element-keyed grid/team maps are normalized to \`grids[]\` and \`teams[]\` paths so registry additions do not create new semantic path names. Every discovered path receives either an explicit rule or the conservative preserve fallback.

## Future Sparse-Export Rule

${audit.contract.sparseExportRule}

Generic falsy compaction (for example, \`if (!value) delete field\`) is forbidden because it merges \`0\`, \`false\`, \`\"\"\`, \`null\`, and missing.

## Semantic Matrix

| Path | Observed Type | Missing | Null | Zero / False / Empty | Omission Safe | Risk | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
${matrix}

## High-Risk Fields

Ownership and obtained flags, progression numbers, copy counts and quantities, exact variant identity, references, canonical \`slot_index\`, positional collections, and Eternal/Evoker state are protected with \`omissionClass: never\`. Explicit zero and false are not inferred from absence for these fields. Null references represent explicit none where the current serializer supports them; missing remains distinct.

Empty grid/team position rows are represented by absence from their positional arrays in the current dense export. An empty positional array is an explicit empty configuration, not unknown. Present rows must retain canonical slot indices. Phase 4B must not sparsify positional arrays.

## Omission-Safe Candidates

${safe}

These equivalences are narrow contract rules, not a generic treatment of strings or booleans. Machine equivalence is proven by reconstructing the exact default for the allowlisted path. Whether an AI interprets the sparse form correctly and whether the byte saving justifies complexity remain separate Phase 4B questions.

The three decisions remain separate:

1. Machine semantics: the exact v1 allowlist can reconstruct the explicit value.
2. AI interpretation: not behaviorally verified in Phase 4A.
3. Value: measured only as theoretical serialized-member opportunity until a real Phase 4B candidate exists.

## Unknown / Preserve Fields

${unknown}

Unproven fields remain preserved. This category is not permission to infer a default.

## Authority Analysis

${authorityReport(audit.authority.conflicts)}

Authority is domain-specific: the character registry controls exact playable variant identity and roster ownership; Eternal and Evoker trackers control their own obtained/progression facts. Registration seeds these trackers independently. A disagreement is preserved and surfaced rather than silently reconciled.

## Production-Scale Frequency / Size Analysis

Phase 3 stress raw candidate bytes: ${audit.stress.rawAccountBytes}.

| Field | Value State | Occurrences | Serialized Member Bytes* | Semantics |
| --- | --- | ---: | ---: | --- |
${opportunity}

**THEORETICAL ONLY:** exact allowlisted default occurrences: ${audit.stress.theoreticalSafeOccurrences}; serialized member bytes represented: ${audit.stress.theoreticalMemberBytes}. This is not a measured sparse prompt/token reduction and includes no accounting for comma removal or downstream prompt effects.

### Future Pruning Priority Matrix

| Field Pattern | Frequency | Potential Member Bytes* | Semantic Risk | Candidate Priority |
| --- | ---: | ---: | --- | --- |
${pruningMatrix}

## Schema / Runtime Compatibility Findings

- SQL defaults and serializer coalescing make owned character progression/text/favorite fields dense today; the sparse contract is not active.
- \`wiki_details\` is serializer-option dependent and its raw external object shape is intentionally preserve-only.
- \`recurring_tasks\` may be omitted only by the existing root include/mode contract; its nested fields are not therefore omission-safe.
- Nested versus compact grid references are existing format variants. Reference fields and positional identity remain protected in both forms.
- The evaluation harness intentionally uses a permissive \`AccountExport\` type, so runtime inventory is validated against full fixtures plus a sanitized serializer-branch coverage fixture rather than trusting TypeScript shape alone.
- Existing sanitized fixture enum mismatches found: ${audit.schemaFixtureMismatches.length}. These are documented Phase 0 fixture weaknesses and are not silently corrected in Phase 4A:
${audit.schemaFixtureMismatches.map((row) => `  - \`${row.path}\` = \`${row.value}\`: ${row.reason}`).join('\n')}

## Duplication Findings

- Derived-summary ownership and distribution counts intentionally duplicate raw evidence for orientation.
- Export \`summary\`/\`readiness_summary\` and Phase 3 derived readiness overlap intentionally; raw authority remains present.
- No duplicate raw field is removed in Phase 4A. Any later removal needs its own source-of-authority and omission-equivalence proof.

## Earlier Candidate Immutability

| Artifact | Expected Bytes | Actual Bytes |
| --- | ---: | ---: |
| Baseline stress assessment | ${prompt.expected.baseline} | ${prompt.actual.baseline} |
| Phase 1A stress assessment | ${prompt.expected.phase1a} | ${prompt.actual.phase1a} |
| Phase 2 stress assessment | ${prompt.expected.phase2} | ${prompt.actual.phase2} |
| Phase 3 stress assessment | ${prompt.expected.phase3} | ${prompt.actual.phase3} |

Prompt immutability failures: ${prompt.failures}.

## Recommended Phase 4B Scope

Proceed only with a schema-aware allowlist for empty character note fields and false favorite flags, then measure actual output. Weapon/summon copy notes and AX-skill defaults may follow in the same experiment only if record-specific reconstruction remains explicit. Do not omit numeric progression, ownership/obtained flags, counts, references, nulls, empty arrays, or slot identity.

## Production Status

Analysis/evaluation-only. No production export, prompt, response contract, D1 schema, or runtime behavior changed.
`;
}
