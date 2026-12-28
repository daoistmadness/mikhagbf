import { isDeepStrictEqual } from 'node:util';
import { buildDerivedSummary, DERIVED_SUMMARY_VERSION, validateDerivedSummary, type AiDerivedSummaryV1 } from '../derived-summary';
import {
  buildFieldSemanticsV1OmissionContract,
  FIELD_SEMANTICS_VERSION,
  type FieldSemantics,
  type FieldSemanticsContract
} from '../field-semantics/contract';
import { serializeAccountExport, summarizeStructuralRegressions, utf8Bytes } from '../harness';
import { getAiTaskDefinition } from '../task-modes';
import type { AccountExport, EvalCase } from '../types';
import { buildPhase3Candidate, buildPhase3CandidatePrompt, RAW_ACCOUNT_MARKER, serializeDerivedSummary } from './phase-3';

export const PHASE_4B_CANDIDATE_METADATA = {
  candidate: 'phase-4b',
  characterProjection: 'phase-1a',
  responseContracts: 'phase-2',
  derivedSummary: DERIVED_SUMMARY_VERSION,
  fieldSemantics: FIELD_SEMANTICS_VERSION,
  sparseRawFields: true,
  genericFalsyPruning: false,
  fieldRenaming: false,
  structureFlattening: false,
  productionDefault: false
} as const;

export const SPARSE_SEMANTICS_HEADING = '## Sparse Export Semantics';
export const SPARSE_SEMANTICS_TEXT = `${SPARSE_SEMANTICS_HEADING}

This raw export uses ${FIELD_SEMANTICS_VERSION}. Only contract-allowlisted defaults are omitted: an omitted allowlisted note-like field means empty/no recorded note, and an omitted allowlisted favorite field means false/not marked favorite. Every other missing or null field retains its normal schema meaning, including unknown or untracked; never infer a default for it.`;

export interface OmissionRecord {
  path: string;
  location: string;
  value: '' | false;
  semanticPredicate: string;
  contractVersion: typeof FIELD_SEMANTICS_VERSION;
  bytesRemoved: number;
}

export interface SparseResult<T> {
  value: T;
  omissions: OmissionRecord[];
  eligibleOmissions: number;
  eligibleOmissionsMissed: number;
}

export interface Phase4bCandidate {
  phase3RawAccount: AccountExport;
  sparseRawAccount: AccountExport;
  derivedSummary: AiDerivedSummaryV1;
  omissions: OmissionRecord[];
  eligibleOmissions: number;
  eligibleOmissionsMissed: number;
}

function omissionValue(field: FieldSemantics): '' | false | undefined {
  if (field.omissionClass === 'safe-if-empty' && field.omissionEquivalentTo === '""') return '';
  if (field.omissionClass === 'safe-if-default' && field.omissionEquivalentTo === 'false') return false;
  return undefined;
}

function canonicalChildPath(parentPath: string, key: string) {
  return parentPath ? `${parentPath}.${key}` : key;
}

function childCollectionPath(parentPath: string) {
  return `${parentPath}[]`;
}

function cloneSparse(
  value: unknown,
  path: string,
  location: string,
  allowlist: Map<string, FieldSemantics>,
  omissions: OmissionRecord[],
  counts: { eligible: number }
): unknown {
  if (Array.isArray(value)) return value.map((item, index) => cloneSparse(item, childCollectionPath(path), `${location}/${index}`, allowlist, omissions, counts));
  if (!value || typeof value !== 'object') return value;

  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    const childPath = canonicalChildPath(path, key);
    const semantics = allowlist.get(childPath);
    const expected = semantics ? omissionValue(semantics) : undefined;
    if (semantics && expected !== undefined && child === expected) {
      counts.eligible++;
      const memberBytes = utf8Bytes(`${JSON.stringify(key)}:${JSON.stringify(child)},`);
      omissions.push({
        path: childPath,
        location: `${location}/${key}`,
        value: expected,
        semanticPredicate: `${childPath} == ${JSON.stringify(expected)} -> omitted means ${semantics.omissionEquivalentTo}`,
        contractVersion: FIELD_SEMANTICS_VERSION,
        bytesRemoved: memberBytes
      });
      continue;
    }
    if ((path === 'grids' || path === 'teams') && Array.isArray(child)) {
      result[key] = child.map((item, index) => cloneSparse(item, `${path}[]`, `${location}/${key}/${index}`, allowlist, omissions, counts));
    } else {
      result[key] = cloneSparse(child, childPath, `${location}/${key}`, allowlist, omissions, counts);
    }
  }
  return result;
}

export function applyFieldSemanticsOmissions<T>(value: T, contract: FieldSemanticsContract = buildFieldSemanticsV1OmissionContract()): SparseResult<T> {
  const receivedVersion = String(contract.version);
  if (receivedVersion !== FIELD_SEMANTICS_VERSION) throw new Error(`Phase 4B requires ${FIELD_SEMANTICS_VERSION}; received ${receivedVersion}.`);
  const allowlist = new Map(contract.fields.filter((field) => field.omissionSafe).map((field) => [field.path, field]));
  const omissions: OmissionRecord[] = [];
  const counts = { eligible: 0 };
  const sparse = cloneSparse(value, '', '', allowlist, omissions, counts) as T;
  return { value: sparse, omissions, eligibleOmissions: counts.eligible, eligibleOmissionsMissed: counts.eligible - omissions.length };
}

function rehydrate(
  value: unknown,
  path: string,
  allowlistByParent: Map<string, Array<{ key: string; field: FieldSemantics }>>
): unknown {
  if (Array.isArray(value)) return value.map((item) => rehydrate(item, childCollectionPath(path), allowlistByParent));
  if (!value || typeof value !== 'object') return value;
  const source = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(source)) {
    if ((path === 'grids' || path === 'teams') && Array.isArray(child)) result[key] = child.map((item) => rehydrate(item, `${path}[]`, allowlistByParent));
    else result[key] = rehydrate(child, canonicalChildPath(path, key), allowlistByParent);
  }
  for (const { key, field } of allowlistByParent.get(path) ?? []) {
    if (!Object.hasOwn(result, key)) result[key] = omissionValue(field);
  }
  return result;
}

export function rehydrateSparseAccordingToSemantics<T>(value: T, contract: FieldSemanticsContract = buildFieldSemanticsV1OmissionContract()): T {
  const receivedVersion = String(contract.version);
  if (receivedVersion !== FIELD_SEMANTICS_VERSION) throw new Error(`Phase 4B requires ${FIELD_SEMANTICS_VERSION}; received ${receivedVersion}.`);
  const byParent = new Map<string, Array<{ key: string; field: FieldSemantics }>>();
  for (const field of contract.fields.filter((entry) => entry.omissionSafe)) {
    const boundary = field.path.lastIndexOf('.');
    if (boundary < 0) continue;
    const parent = field.path.slice(0, boundary);
    const key = field.path.slice(boundary + 1);
    const rows = byParent.get(parent) ?? [];
    rows.push({ key, field });
    byParent.set(parent, rows);
  }
  return rehydrate(value, '', byParent) as T;
}

function canonicalizeObjectMemberOrder(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeObjectMemberOrder);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, child]) => [key, canonicalizeObjectMemberOrder(child)]));
}

export function buildPhase4bCandidate(evalCase: EvalCase, baseline: AccountExport): Phase4bCandidate {
  const phase3 = buildPhase3Candidate(evalCase, baseline);
  const sparse = applyFieldSemanticsOmissions(phase3.rawAccount);
  return {
    phase3RawAccount: phase3.rawAccount,
    sparseRawAccount: sparse.value,
    derivedSummary: phase3.derivedSummary,
    omissions: sparse.omissions,
    eligibleOmissions: sparse.eligibleOmissions,
    eligibleOmissionsMissed: sparse.eligibleOmissionsMissed
  };
}

export function buildPhase4bCandidatePrompt(evalCase: EvalCase, baseline: AccountExport): string {
  const phase3Prompt = buildPhase3CandidatePrompt(evalCase, baseline);
  const candidate = buildPhase4bCandidate(evalCase, baseline);
  const denseJson = serializeAccountExport(candidate.phase3RawAccount);
  const sparseJson = serializeAccountExport(candidate.sparseRawAccount);
  const markerIndex = phase3Prompt.indexOf(RAW_ACCOUNT_MARKER);
  if (markerIndex < 0 || phase3Prompt.indexOf(RAW_ACCOUNT_MARKER, markerIndex + 1) >= 0) throw new Error(`Expected exactly one raw account marker in ${evalCase.id}.`);
  const denseStart = markerIndex + RAW_ACCOUNT_MARKER.length + 1;
  if (phase3Prompt.slice(denseStart) !== denseJson) throw new Error(`Phase 3 raw account suffix changed for ${evalCase.id}.`);
  return `${phase3Prompt.slice(0, markerIndex)}${SPARSE_SEMANTICS_TEXT}\n\n${RAW_ACCOUNT_MARKER}\n${sparseJson}`;
}

export function validatePhase4bCandidate(evalCase: EvalCase, baseline: AccountExport) {
  const candidate = buildPhase4bCandidate(evalCase, baseline);
  const contract = buildFieldSemanticsV1OmissionContract();
  const rehydrated = rehydrateSparseAccordingToSemantics(candidate.sparseRawAccount, contract);
  const definition = getAiTaskDefinition(evalCase.taskMode);
  const unsafeOmissions = candidate.omissions.filter((record) => {
    const field = contract.fields.find((entry) => entry.path === record.path);
    return !field?.omissionSafe || omissionValue(field) !== record.value;
  }).length;
  const safeNondefaultValuesOmitted = candidate.omissions.filter((record) => record.value !== '' && record.value !== false).length;
  const semanticRehydrationFailures = isDeepStrictEqual(rehydrated, candidate.phase3RawAccount) ? 0 : 1;
  const summaryInconsistencies = validateDerivedSummary(candidate.derivedSummary, rehydrated, definition.summaryPolicy).length;
  const summaryChanged = serializeDerivedSummary(candidate.derivedSummary) === serializeDerivedSummary(buildPhase3Candidate(evalCase, baseline).derivedSummary) ? 0 : 1;
  const secondPass = applyFieldSemanticsOmissions(candidate.sparseRawAccount, contract);
  const prompt = buildPhase4bCandidatePrompt(evalCase, baseline);
  const sparsePromptSemanticsFailures = [FIELD_SEMANTICS_VERSION, 'omitted allowlisted note-like field means empty', 'omitted allowlisted favorite field means false', 'Every other missing or null field retains its normal schema meaning'].filter((marker) => !prompt.includes(marker)).length;
  const structural = summarizeStructuralRegressions(
    canonicalizeObjectMemberOrder(candidate.phase3RawAccount) as AccountExport,
    canonicalizeObjectMemberOrder(rehydrated) as AccountExport,
    evalCase.expectedInvariants.projectionPolicy
  );
  return {
    candidate,
    rehydrated,
    counters: {
      unsafeFieldsOmitted: unsafeOmissions,
      eligibleSafeOmissionsMissed: candidate.eligibleOmissionsMissed + secondPass.eligibleOmissions,
      safeNondefaultValuesOmitted,
      semanticRehydrationFailures,
      contractVersionMismatches: contract.version === FIELD_SEMANTICS_VERSION ? 0 : 1,
      sparsePromptSemanticsFailures,
      summarySparseInconsistencies: summaryInconsistencies + summaryChanged,
      previousStructuralRegressions: structural.total
    },
    structural
  };
}
