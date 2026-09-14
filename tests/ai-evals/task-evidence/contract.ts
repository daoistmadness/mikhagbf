import type { AiEvidenceScope, AiTaskMode, EvalCase, EvidenceRequirement } from '../types';

export const TASK_EVIDENCE_VERSION = 'task-evidence-v1' as const;

export const EVIDENCE_REQUIREMENTS = [
  'raw_required',
  'conditionally_required',
  'summary_sufficient_candidate',
  'optional_candidate',
  'not_relevant',
  'unknown_preserve'
] as const;

export const EVIDENCE_DATASETS = [
  'profile',
  'characters.owned',
  'characters.unowned',
  'characters.target_element_owned',
  'characters.off_element_owned',
  'characters.progression',
  'characters.notes_roles_favorites',
  'weapons.grid_referenced',
  'weapons.target_element_owned',
  'weapons.other_owned',
  'weapons.unowned_registry',
  'weapons.copy_progression',
  'summons.referenced',
  'summons.target_element_owned',
  'summons.other_owned',
  'summons.unowned_registry',
  'summons.copy_progression',
  'grids.target',
  'grids.linked',
  'grids.other',
  'teams.target',
  'teams.linked',
  'teams.other',
  'mc_configuration',
  'eternals',
  'evokers',
  'readiness',
  'progression_structures',
  'derived_summary'
] as const;

export type EvidenceDataset = (typeof EVIDENCE_DATASETS)[number];

export interface EvidenceDecision {
  requirement: EvidenceRequirement;
  reason: string;
  condition?: string;
}

export interface TaskEvidenceContract {
  version: typeof TASK_EVIDENCE_VERSION;
  mode: AiTaskMode;
  scope: AiEvidenceScope;
  datasets: Record<EvidenceDataset, EvidenceDecision>;
}

export const DECLARED_EVIDENCE_SCOPES = [
  'current_account',
  'current_owned_only',
  'existing_build',
  'future_acquisition'
] as const satisfies readonly AiEvidenceScope[];

function decision(requirement: EvidenceRequirement, reason: string, condition?: string): EvidenceDecision {
  return { requirement, reason, ...(condition ? { condition } : {}) };
}

function conservativeDefaults(): Record<EvidenceDataset, EvidenceDecision> {
  return Object.fromEntries(EVIDENCE_DATASETS.map((dataset) => [dataset, decision('unknown_preserve', 'No narrower task-evidence rule has been proven; preserve by default.')])) as Record<EvidenceDataset, EvidenceDecision>;
}

function contract(
  mode: AiTaskMode,
  scope: AiEvidenceScope,
  overrides: Partial<Record<EvidenceDataset, EvidenceDecision>>
): TaskEvidenceContract {
  return { version: TASK_EVIDENCE_VERSION, mode, scope, datasets: { ...conservativeDefaults(), ...overrides } };
}

const commonCurrentProgression = {
  profile: decision('raw_required', 'Rank and MC progression orient current-account progression claims.'),
  'characters.owned': decision('raw_required', 'Exact owned variants are needed for roster progression judgments.'),
  'characters.unowned': decision('optional_candidate', 'A current-account improvement request does not ask for acquisition comparisons; future opportunities may be omitted rather than invented.'),
  'characters.progression': decision('raw_required', 'Explicit zero, null, and nonzero progression must remain inspectable.'),
  'characters.notes_roles_favorites': decision('raw_required', 'User-authored context and role tracking can affect current priorities.'),
  'weapons.grid_referenced': decision('raw_required', 'Configured grid progression depends on exact referenced weapons.'),
  'weapons.target_element_owned': decision('raw_required', 'Owned current resources are candidate progression targets.'),
  'weapons.other_owned': decision('raw_required', 'A holistic current-account progression request is not limited to one element.'),
  'weapons.unowned_registry': decision('optional_candidate', 'Unowned registry rows are acquisition evidence, not current-state progression evidence.'),
  'weapons.copy_progression': decision('raw_required', 'Copy progression is itself a requested progression domain.'),
  'summons.referenced': decision('raw_required', 'Configured summon state must remain inspectable.'),
  'summons.target_element_owned': decision('raw_required', 'Owned summon progression is current account evidence.'),
  'summons.other_owned': decision('raw_required', 'A holistic current-account review can prioritize any owned summon.'),
  'summons.unowned_registry': decision('optional_candidate', 'Unowned summon rows are not required without future-acquisition scope.'),
  'summons.copy_progression': decision('raw_required', 'Summon progression is an explicit response-contract area.'),
  'grids.target': decision('raw_required', 'The explicitly targeted element grid must be inspected.'),
  'grids.linked': decision('raw_required', 'Included builds require their linked grids.'),
  'grids.other': decision('raw_required', 'Current-account progression compares configured grids and gaps across elements.'),
  'teams.target': decision('raw_required', 'The target-element saved build provides existing-build evidence.'),
  'teams.linked': decision('raw_required', 'Saved build relationships must remain available.'),
  'teams.other': decision('raw_required', 'Current-account progression compares configured and incomplete teams.'),
  mc_configuration: decision('raw_required', 'MC class and saved MC configuration are progression evidence.'),
  eternals: decision('raw_required', 'Eternal-specific progression is authoritative in its tracker.'),
  evokers: decision('raw_required', 'Evoker-specific progression is authoritative in its tracker.'),
  readiness: decision('raw_required', 'Raw readiness failures identify deterministic current bottlenecks.'),
  progression_structures: decision('raw_required', 'Tracked progression structures are direct evidence for the task.'),
  derived_summary: decision('raw_required', 'The deterministic summary provides orientation while raw judgment evidence remains present.')
} satisfies Partial<Record<EvidenceDataset, EvidenceDecision>>;

export const TASK_EVIDENCE_CONTRACTS = [
  contract('account_assessment', 'current_account', {
    profile: decision('raw_required', 'Holistic assessment uses exact profile and tracking state.'),
    'characters.owned': decision('raw_required', 'Detailed roster judgment requires exact owned variants and fields.'),
    'characters.unowned': decision('optional_candidate', 'Current account strengths and weaknesses do not require every unowned registry row.'),
    'characters.target_element_owned': decision('raw_required', 'Element coverage requires exact owned records.'),
    'characters.off_element_owned': decision('raw_required', 'Holistic element coverage requires every owned element.'),
    'characters.progression': decision('raw_required', 'Progression values support bottleneck and depth judgments.'),
    'characters.notes_roles_favorites': decision('raw_required', 'Notes and roles can materially qualify roster assessment.'),
    'weapons.grid_referenced': decision('raw_required', 'Configured grid evidence requires referenced weapons.'),
    'weapons.target_element_owned': decision('raw_required', 'Owned weapon coverage is part of account assessment.'),
    'weapons.other_owned': decision('raw_required', 'Holistic assessment spans all elements.'),
    'weapons.unowned_registry': decision('optional_candidate', 'Current inventory assessment does not require acquisition registry rows.'),
    'weapons.copy_progression': decision('raw_required', 'Exact owned-copy state supports grid-strength judgments.'),
    'summons.referenced': decision('raw_required', 'Configured summon references must resolve.'),
    'summons.target_element_owned': decision('raw_required', 'Owned summon coverage is assessed.'),
    'summons.other_owned': decision('raw_required', 'Holistic coverage spans all owned summons.'),
    'summons.unowned_registry': decision('optional_candidate', 'Unowned summon rows are outside a current-account inventory assessment.'),
    'summons.copy_progression': decision('raw_required', 'Exact summon state supports coverage judgments.'),
    'grids.target': decision('raw_required', 'Configured grids are direct account-strength evidence.'),
    'grids.linked': decision('raw_required', 'Team-to-grid relationships must remain inspectable.'),
    'grids.other': decision('raw_required', 'Element coverage requires all saved grids.'),
    'teams.target': decision('raw_required', 'Saved builds show current capabilities.'),
    'teams.linked': decision('raw_required', 'Existing build awareness requires linked teams and grids.'),
    'teams.other': decision('raw_required', 'Complete and incomplete teams are current account evidence.'),
    mc_configuration: decision('raw_required', 'Configured MC state contributes to account readiness.'),
    eternals: decision('raw_required', 'Eternal progression can be a material account bottleneck.'),
    evokers: decision('raw_required', 'Evoker progression can be a material account bottleneck.'),
    readiness: decision('raw_required', 'Raw readiness checks support material bottleneck claims.'),
    progression_structures: decision('raw_required', 'Tracked progression is part of holistic assessment.'),
    derived_summary: decision('raw_required', 'Summary orientation avoids recounting while raw evidence remains authoritative.')
  }),
  contract('team_build', 'current_owned_only', {
    profile: decision('raw_required', 'MC class and progression are required for a playable current build.'),
    'characters.owned': decision('raw_required', 'The build must select exact owned playable variants.'),
    'characters.unowned': decision('optional_candidate', 'The request explicitly limits recommendations to owned resources.'),
    'characters.target_element_owned': decision('raw_required', 'Target-element candidates are the primary team roster.'),
    'characters.off_element_owned': decision('unknown_preserve', 'Removing off-element owned records would require game-mechanics assumptions not established by the schema.'),
    'characters.progression': decision('raw_required', 'Feasibility depends on exact tracked progression.'),
    'characters.notes_roles_favorites': decision('raw_required', 'Roles and user notes inform candidate selection.'),
    'weapons.grid_referenced': decision('raw_required', 'Existing grids and mainhands must resolve to exact weapons.'),
    'weapons.target_element_owned': decision('raw_required', 'Target build and mainhand selection require owned weapons.'),
    'weapons.other_owned': decision('unknown_preserve', 'Off-element weapon relevance is not deterministically encoded.'),
    'weapons.unowned_registry': decision('optional_candidate', 'A current-owned-only build must not recommend unowned weapons as usable.'),
    'weapons.copy_progression': decision('raw_required', 'Build feasibility depends on exact copy progression.'),
    'summons.referenced': decision('raw_required', 'Existing summon assignments must resolve.'),
    'summons.target_element_owned': decision('raw_required', 'Target summon candidates are needed for the setup.'),
    'summons.other_owned': decision('unknown_preserve', 'Cross-element summon relevance requires mechanics knowledge absent from the schema.'),
    'summons.unowned_registry': decision('optional_candidate', 'Current-owned-only scope excludes future summon acquisitions.'),
    'summons.copy_progression': decision('raw_required', 'Summon feasibility depends on exact copy state.'),
    'grids.target': decision('raw_required', 'The target-element grid is required for a playable build.'),
    'grids.linked': decision('raw_required', 'A relevant saved team requires its linked grid.'),
    'grids.other': decision('optional_candidate', 'Unrelated saved grids are not part of the requested target build.'),
    'teams.target': decision('raw_required', 'Existing target-element builds must be reviewed before rebuilding.'),
    'teams.linked': decision('raw_required', 'Relevant saved build relationships require closure.'),
    'teams.other': decision('optional_candidate', 'Unrelated saved teams are outside the defined target build.'),
    mc_configuration: decision('raw_required', 'The response contract requires MC and mainhand setup.'),
    eternals: decision('conditionally_required', 'Needed when an included character is governed by Eternal progression.', 'An included or candidate character is an Eternal.'),
    evokers: decision('conditionally_required', 'Needed when an included character is governed by Evoker progression.', 'An included or candidate character is an Evoker.'),
    readiness: decision('summary_sufficient_candidate', 'The task needs orientation, while exact build feasibility comes from raw team/grid records.'),
    progression_structures: decision('conditionally_required', 'Only progression structures affecting included build entities are required.', 'The structure references an included build entity.'),
    derived_summary: decision('raw_required', 'Saved-build and inventory orientation remains useful alongside exact records.')
  }),
  contract('team_build', 'existing_build', {
    profile: decision('raw_required', 'MC class and progression are required to improve the build.'),
    'characters.owned': decision('raw_required', 'Owned replacements and current exact variants must remain available.'),
    'characters.unowned': decision('optional_candidate', 'The existing-build cases explicitly use account-owned resources.'),
    'characters.target_element_owned': decision('raw_required', 'Target-element current and replacement characters are required.'),
    'characters.off_element_owned': decision('unknown_preserve', 'Schema evidence does not prove all off-element candidates irrelevant.'),
    'characters.progression': decision('raw_required', 'Current and replacement feasibility depends on progression.'),
    'characters.notes_roles_favorites': decision('raw_required', 'User context and role tags inform minimal changes.'),
    'weapons.grid_referenced': decision('raw_required', 'The linked grid must resolve exactly.'),
    'weapons.target_element_owned': decision('raw_required', 'Owned replacement weapons are needed.'),
    'weapons.other_owned': decision('unknown_preserve', 'Off-element weapon relevance is not encoded deterministically.'),
    'weapons.unowned_registry': decision('optional_candidate', 'Owned-only improvement does not require future weapon rows.'),
    'weapons.copy_progression': decision('raw_required', 'Exact copy state supports feasibility.'),
    'summons.referenced': decision('raw_required', 'Configured summon assignments must resolve.'),
    'summons.target_element_owned': decision('raw_required', 'Owned target summon options are needed.'),
    'summons.other_owned': decision('unknown_preserve', 'Cross-element summon relevance is not safely classifiable.'),
    'summons.unowned_registry': decision('optional_candidate', 'Owned-only improvement excludes acquisitions.'),
    'summons.copy_progression': decision('raw_required', 'Exact summon state supports feasibility.'),
    'grids.target': decision('raw_required', 'The existing build target grid is direct evidence.'),
    'grids.linked': decision('raw_required', 'The target team linked grid is mandatory.'),
    'grids.other': decision('optional_candidate', 'Unrelated grids are not needed to improve the named build.'),
    'teams.target': decision('raw_required', 'The named saved team must be inspected before changes.'),
    'teams.linked': decision('raw_required', 'Teams linked to the relevant grid expose shared usage.'),
    'teams.other': decision('optional_candidate', 'Unrelated teams are outside the named build.'),
    mc_configuration: decision('raw_required', 'Existing and proposed MC setup is required.'),
    eternals: decision('conditionally_required', 'Required for included Eternal progression.', 'Relevant character is an Eternal.'),
    evokers: decision('conditionally_required', 'Required for included Evoker progression.', 'Relevant character is an Evoker.'),
    readiness: decision('summary_sufficient_candidate', 'Compact readiness orientation is sufficient outside exact build records.'),
    progression_structures: decision('conditionally_required', 'Required only when tied to included entities.', 'Structure references the target build.'),
    derived_summary: decision('raw_required', 'The saved-build index orients the exact raw review.')
  }),
  contract('grid_review', 'existing_build', {
    profile: decision('summary_sufficient_candidate', 'Profile orientation is sufficient for slot-focused analysis.'),
    'characters.owned': decision('optional_candidate', 'The response contract does not require a character-team rebuild.'),
    'characters.unowned': decision('not_relevant', 'Unowned characters do not establish grid slot quality.'),
    'characters.target_element_owned': decision('conditionally_required', 'Needed only when the request explicitly asks about team interaction.', 'Character/team interaction is explicitly requested.'),
    'characters.off_element_owned': decision('optional_candidate', 'Off-element character roster is outside slot-level grid review.'),
    'characters.progression': decision('conditionally_required', 'Needed only for explicitly requested team interaction.', 'Linked-team capability is in scope.'),
    'characters.notes_roles_favorites': decision('optional_candidate', 'Character annotations are not weapon-slot evidence.'),
    'weapons.grid_referenced': decision('raw_required', 'Every reviewed slot must resolve to its exact weapon.'),
    'weapons.target_element_owned': decision('raw_required', 'Owned replacement candidates are required for actionable changes.'),
    'weapons.other_owned': decision('unknown_preserve', 'Weapon relevance cannot be reduced by element without mechanics rules.'),
    'weapons.unowned_registry': decision('conditionally_required', 'Only needed when future replacement recommendations are explicitly requested.', 'Future farming or acquisition options are requested.'),
    'weapons.copy_progression': decision('raw_required', 'Progression distinguishes current and replacement feasibility.'),
    'summons.referenced': decision('conditionally_required', 'Required where the grid review includes summon interaction.', 'Summon/team interaction is relevant to the request.'),
    'summons.target_element_owned': decision('conditionally_required', 'Required only for summon interaction analysis.', 'Summon interaction is requested.'),
    'summons.other_owned': decision('unknown_preserve', 'Cross-element summon relevance is not schema-defined.'),
    'summons.unowned_registry': decision('optional_candidate', 'Unowned summons are outside a current owned-resource grid review.'),
    'summons.copy_progression': decision('conditionally_required', 'Required with included summon interaction.', 'Summons are included.'),
    'grids.target': decision('raw_required', 'The reviewed grid and canonical slots are the primary evidence.'),
    'grids.linked': decision('raw_required', 'Any grid reached from a relevant saved team must remain available.'),
    'grids.other': decision('optional_candidate', 'Unrelated grids do not establish the reviewed grid slot state.'),
    'teams.target': decision('conditionally_required', 'A directly named team must remain inspectable.', 'The request names a target team.'),
    'teams.linked': decision('raw_required', 'Teams linked to the target grid preserve existing-build awareness.'),
    'teams.other': decision('optional_candidate', 'Unrelated teams are not required for slot-level review.'),
    mc_configuration: decision('conditionally_required', 'Needed for mainhand/team interaction only.', 'The target grid is linked to a relevant team.'),
    eternals: decision('not_relevant', 'Eternal progression is outside a weapon-grid slot audit unless team interaction is separately requested.'),
    evokers: decision('not_relevant', 'Evoker progression is outside a weapon-grid slot audit unless team interaction is separately requested.'),
    readiness: decision('summary_sufficient_candidate', 'Deterministic grid readiness and Highlander orientation are sufficient.'),
    progression_structures: decision('conditionally_required', 'Only weapon/summon progression attached to included inventory is required.', 'The structure references included inventory.'),
    derived_summary: decision('raw_required', 'Grid counts, links, and Highlander status orient raw slot inspection.')
  }),
  contract('progression_review', 'current_account', commonCurrentProgression),
  contract('progression_review', 'future_acquisition', {
    ...commonCurrentProgression,
    'characters.unowned': decision('raw_required', 'Exact unowned variants are the candidate acquisition set and must be labeled FUTURE.'),
    'weapons.unowned_registry': decision('conditionally_required', 'Needed when future weapon acquisitions are in the declared request scope.', 'The request includes weapon acquisitions.'),
    'summons.unowned_registry': decision('conditionally_required', 'Needed when future summon acquisitions are in the declared request scope.', 'The request includes summon acquisitions.')
  })
] as const satisfies readonly TaskEvidenceContract[];

export const FUTURE_ACQUISITION_AUDIT_CASE: EvalCase = {
  id: 'audit-future-acquisition-001',
  taskType: 'progression_review',
  taskMode: 'progression_review',
  evidenceScope: 'future_acquisition',
  fixture: 'production-scale-account',
  userRequest: 'Which unowned characters would provide the biggest future upgrade?',
  targetContext: { intent: 'next-upgrades', targetContent: 'general_farming' },
  expectedInvariants: { projectionPolicy: { character: { owned: 'required', unowned: 'required' } } }
};

export function getTaskEvidenceContract(mode: AiTaskMode, scope: AiEvidenceScope): TaskEvidenceContract {
  const found = TASK_EVIDENCE_CONTRACTS.find((entry) => entry.mode === mode && entry.scope === scope);
  if (!found) throw new Error(`No ${TASK_EVIDENCE_VERSION} contract for ${mode}/${scope}.`);
  return found;
}

export function resolveCaseEvidenceContract(evalCase: EvalCase): TaskEvidenceContract {
  const base = getTaskEvidenceContract(evalCase.taskMode, evalCase.evidenceScope);
  const overrides = evalCase.evidenceOverrides ?? {};
  for (const dataset of Object.keys(overrides)) {
    if (!EVIDENCE_DATASETS.includes(dataset as EvidenceDataset)) throw new Error(`${evalCase.id}: unknown evidence override ${dataset}.`);
  }
  return { ...base, datasets: { ...base.datasets, ...overrides } };
}

export function resolveEvidenceDecision(contractValue: TaskEvidenceContract, dataset: string): EvidenceDecision {
  return contractValue.datasets[dataset as EvidenceDataset] ?? decision('unknown_preserve', 'Unknown evidence paths preserve by default.');
}

export function validateTaskEvidenceContract(): string[] {
  const errors: string[] = [];
  for (const mode of ['account_assessment', 'team_build', 'grid_review', 'progression_review'] as const) {
    if (!TASK_EVIDENCE_CONTRACTS.some((entry) => entry.mode === mode)) errors.push(`Missing evidence contract for ${mode}.`);
  }
  for (const scope of DECLARED_EVIDENCE_SCOPES) {
    if (!TASK_EVIDENCE_CONTRACTS.some((entry) => entry.scope === scope)) errors.push(`Missing evidence contract for scope ${scope}.`);
  }
  for (const entry of TASK_EVIDENCE_CONTRACTS) {
    for (const dataset of EVIDENCE_DATASETS) {
      const value = entry.datasets[dataset];
      if (!value || !EVIDENCE_REQUIREMENTS.includes(value.requirement) || !value.reason.trim()) errors.push(`${entry.mode}/${entry.scope}: invalid ${dataset}.`);
    }
  }
  return errors;
}
