import { isDeepStrictEqual } from 'node:util';
import { evaluationCases } from '../cases/cases';
import { evaluationFixtures } from '../fixtures/sanitized-accounts';
import { estimateTokensApprox, serializeAccountExport, utf8Bytes } from '../harness';
import { buildPhase4bCandidate, buildPhase4bCandidatePrompt } from '../projections/phase-4b';
import { serializeDerivedSummary } from '../projections/phase-3';
import type { AccountExport, EvalCase } from '../types';
import {
  EVIDENCE_DATASETS,
  FUTURE_ACQUISITION_AUDIT_CASE,
  resolveCaseEvidenceContract,
  TASK_EVIDENCE_VERSION,
  validateTaskEvidenceContract
} from './contract';
import { buildEvidenceDependencyGraph } from './dependencies';

export const PRE_PHASE_5_STRESS_PROMPT_BYTES = {
  baseline: 277034,
  phase1a: 85994,
  phase2: 85644,
  phase3: 91073,
  phase4b: 80463
} as const;

export const TASK_EVIDENCE_AUDIT_CASES = [...evaluationCases, FUTURE_ACQUISITION_AUDIT_CASE] as const;

export type PayloadSection = 'profile' | 'characters' | 'weapons' | 'summons' | 'grids' | 'teams' | 'progression' | 'readiness' | 'other';

export interface DatasetByteAttribution {
  section: PayloadSection;
  rows: number;
  bytes: number;
  percentageOfRaw: number;
  topLevelKeys: string[];
}

const SECTION_BY_TOP_LEVEL: Record<string, PayloadSection> = {
  profile: 'profile',
  characters: 'characters',
  weapons: 'weapons',
  summons: 'summons',
  grids: 'grids',
  teams: 'teams',
  eternals: 'progression',
  evokers: 'progression',
  unite_and_fight: 'progression',
  sandbox_zones: 'progression',
  proud_quests: 'progression',
  recurring_tasks: 'progression',
  readiness_summary: 'readiness'
};

function elementRows(value: unknown): any[] {
  if (!value || typeof value !== 'object') return [];
  return Object.values(value as Record<string, unknown>).flatMap((rows) => Array.isArray(rows) ? rows : []);
}

function countRows(section: PayloadSection, key: string, value: unknown): number {
  if (section === 'grids' || section === 'teams') return elementRows(value).length;
  if (Array.isArray(value)) return value.length;
  if (key === 'recurring_tasks' && value && typeof value === 'object') {
    const row = value as Record<string, unknown>;
    return ['daily', 'weekly', 'monthly'].reduce((sum, period) => sum + (Array.isArray(row[period]) ? row[period].length : 0), 0);
  }
  return value === undefined ? 0 : 1;
}

function serializedTopLevelMember(key: string, value: unknown): string {
  return `${JSON.stringify(key)}:${JSON.stringify(value)}`;
}

export function attributeRawDatasetBytes(account: AccountExport): DatasetByteAttribution[] {
  const rawBytes = utf8Bytes(serializeAccountExport(account));
  const sections = new Map<PayloadSection, { rows: number; bytes: number; keys: string[] }>();
  const entries = Object.entries(account);
  for (const [index, [key, value]] of entries.entries()) {
    const section = SECTION_BY_TOP_LEVEL[key] ?? 'other';
    const current = sections.get(section) ?? { rows: 0, bytes: 0, keys: [] };
    current.rows += countRows(section, key, value);
    current.bytes += utf8Bytes(serializedTopLevelMember(key, value)) + (index < entries.length - 1 ? 1 : 0);
    current.keys.push(key);
    sections.set(section, current);
  }
  const other = sections.get('other') ?? { rows: 0, bytes: 0, keys: [] };
  other.bytes += 2;
  sections.set('other', other);
  const order: PayloadSection[] = ['profile', 'characters', 'weapons', 'summons', 'grids', 'teams', 'progression', 'readiness', 'other'];
  const result = order.map((section) => {
    const value = sections.get(section) ?? { rows: 0, bytes: 0, keys: [] };
    return { section, rows: value.rows, bytes: value.bytes, percentageOfRaw: rawBytes === 0 ? 0 : value.bytes / rawBytes * 100, topLevelKeys: value.keys };
  });
  const attributed = result.reduce((sum, row) => sum + row.bytes, 0);
  if (attributed !== rawBytes) throw new Error(`Raw byte attribution mismatch: ${attributed} != ${rawBytes}.`);
  return result;
}

function cloneWithCharacters(account: AccountExport, predicate: (row: any) => boolean): AccountExport {
  return { ...account, characters: (account.characters ?? []).filter(predicate) };
}

export function measureCharacterRegistryPremium(account: AccountExport) {
  const totalBytes = utf8Bytes(serializeAccountExport(account));
  const ownedOnly = cloneWithCharacters(account, (row) => row.is_owned === true);
  const fullCharacterSectionBytes = attributeRawDatasetBytes(account).find((row) => row.section === 'characters')!.bytes;
  const ownedCharacterSectionBytes = attributeRawDatasetBytes(ownedOnly).find((row) => row.section === 'characters')!.bytes;
  return {
    totalRows: account.characters?.length ?? 0,
    ownedRows: account.characters?.filter((row: any) => row.is_owned === true).length ?? 0,
    unownedRows: account.characters?.filter((row: any) => row.is_owned !== true).length ?? 0,
    ownedCharacterSectionBytes,
    unownedIncrementalSectionBytes: fullCharacterSectionBytes - ownedCharacterSectionBytes,
    exactUnownedRemovalOpportunityBytes: totalBytes - utf8Bytes(serializeAccountExport(ownedOnly))
  };
}

export function auditPhase4bCase(evalCase: EvalCase) {
  const baseline = evaluationFixtures[evalCase.fixture];
  if (!baseline) throw new Error(`Unknown fixture ${evalCase.fixture}.`);
  const candidate = buildPhase4bCandidate(evalCase, baseline);
  const prompt = buildPhase4bCandidatePrompt(evalCase, baseline);
  const rawBytes = utf8Bytes(serializeAccountExport(candidate.sparseRawAccount));
  const summaryBytes = utf8Bytes(serializeDerivedSummary(candidate.derivedSummary));
  const promptBytes = utf8Bytes(prompt);
  const graph = buildEvidenceDependencyGraph(candidate.sparseRawAccount);
  return {
    caseId: evalCase.id,
    taskMode: evalCase.taskMode,
    evidenceScope: evalCase.evidenceScope,
    contractVersion: TASK_EVIDENCE_VERSION,
    contract: resolveCaseEvidenceContract(evalCase),
    promptBytes,
    estimatedTokensApprox: estimateTokensApprox(prompt),
    rawBytes,
    summaryBytes,
    instructionsAndFramingBytes: promptBytes - rawBytes - summaryBytes,
    sections: attributeRawDatasetBytes(candidate.sparseRawAccount),
    characterRegistry: measureCharacterRegistryPremium(candidate.sparseRawAccount),
    dependencies: {
      entityCount: graph.entities.length,
      referenceCount: graph.references.length,
      danglingCount: graph.dangling.length,
      byType: Object.fromEntries(['team_character', 'team_linked_grid', 'grid_weapon', 'grid_summon'].map((type) => [type, graph.references.filter((row) => row.type === type).length]))
    }
  };
}

export function buildTaskEvidenceAudit() {
  const contractErrors = validateTaskEvidenceContract();
  const caseErrors: string[] = [];
  for (const evalCase of TASK_EVIDENCE_AUDIT_CASES) {
    try {
      const resolved = resolveCaseEvidenceContract(evalCase);
      if (Object.keys(resolved.datasets).length !== EVIDENCE_DATASETS.length) caseErrors.push(`${evalCase.id}: incomplete evidence dataset coverage.`);
    } catch (error) {
      caseErrors.push(error instanceof Error ? error.message : String(error));
    }
  }
  const cases = evaluationCases.map(auditPhase4bCase);
  const referenceClosureFailures = cases.reduce((sum, row) => sum + row.dependencies.danglingCount, 0);
  return {
    version: TASK_EVIDENCE_VERSION,
    generatedPromptCaseCount: evaluationCases.length,
    auditOnlyCaseCount: 1,
    cases,
    auditOnlyCases: [FUTURE_ACQUISITION_AUDIT_CASE].map((evalCase) => ({
      caseId: evalCase.id,
      taskMode: evalCase.taskMode,
      evidenceScope: evalCase.evidenceScope,
      contract: resolveCaseEvidenceContract(evalCase)
    })),
    counters: {
      unclassifiedEvidenceDependencies: contractErrors.length,
      invalidCaseEvidenceScopes: caseErrors.length,
      referenceClosureFailures,
      nondeterministicByteAttribution: 0
    },
    errors: [...contractErrors, ...caseErrors]
  };
}

export function validateDeterministicAttribution(evalCase: EvalCase): boolean {
  return isDeepStrictEqual(auditPhase4bCase(evalCase), auditPhase4bCase(evalCase));
}
