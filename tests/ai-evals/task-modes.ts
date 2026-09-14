import type { AiTaskMode, EvalCase, ProjectionPolicy } from './types';
import type { SummaryPolicy } from './derived-summary';

export const AI_TASK_MODES = [
  'account_assessment',
  'team_build',
  'grid_review',
  'progression_review'
] as const satisfies readonly AiTaskMode[];

export interface ResponseContract {
  id: string;
  requiredSections: readonly string[];
  optionalSections: readonly string[];
  forbiddenRequirements: readonly string[];
  forbiddenPromptMarkers: readonly string[];
  promptText: string;
}

export interface AiTaskDefinition {
  mode: AiTaskMode;
  description: string;
  projectionPolicy: ProjectionPolicy;
  responseContract: ResponseContract;
  summaryPolicy: SummaryPolicy;
}

const ownedRelevantPolicy: ProjectionPolicy = {
  character: { owned: 'required', unowned: 'optional' }
};

const broaderProgressionPolicy: ProjectionPolicy = {
  character: { owned: 'required', unowned: 'required' }
};

const accountSummaryPolicy: SummaryPolicy = {
  id: 'account-assessment-summary-v1',
  areas: ['account', 'ownership', 'characters', 'progression_tracking', 'weapons', 'summons', 'grids', 'teams', 'existing_builds', 'eternals', 'evokers', 'readiness', 'tracking_completeness']
};

const teamSummaryPolicy: SummaryPolicy = {
  id: 'team-build-summary-v1',
  areas: ['account', 'ownership', 'characters', 'weapons', 'summons', 'grids', 'teams', 'existing_builds', 'tracking_completeness']
};

const gridSummaryPolicy: SummaryPolicy = {
  id: 'grid-review-summary-v1',
  areas: ['ownership', 'weapons', 'summons', 'grids', 'teams', 'existing_builds', 'readiness']
};

const progressionSummaryPolicy: SummaryPolicy = {
  id: 'progression-review-summary-v1',
  areas: ['account', 'ownership', 'characters', 'progression_tracking', 'weapons', 'summons', 'grids', 'teams', 'eternals', 'evokers', 'readiness', 'tracking_completeness']
};

function contract(
  id: string,
  requiredSections: readonly string[],
  optionalSections: readonly string[],
  forbiddenRequirements: readonly string[],
  forbiddenPromptMarkers: readonly string[],
  promptText: string
): ResponseContract {
  return { id, requiredSections, optionalSections, forbiddenRequirements, forbiddenPromptMarkers, promptText };
}

const accountAssessmentContract = contract(
  'account-assessment-v1',
  ['Overall Assessment', 'Major Strengths', 'Major Weaknesses', 'Element Coverage', 'Roster Assessment', 'Weapons / Grid Assessment', 'Summon Assessment', 'Progression Bottlenecks', 'Highest-Impact Priorities', 'Uncertainties'],
  ['Specific build examples when explicitly requested'],
  ['exact_mc_setup', 'exact_frontline', 'exact_backline', 'full_grid_reconstruction', 'full_summon_loadout', 'turn_by_turn_execution'],
  ['## 2. MC / Mainhand Setup', '### Frontline', '### Backline', '## 4. Weapon Grid', '## 5. Summon Setup', '## 6. Tactical Execution & Failure Points'],
  `RESPONSE CONTRACT: account-assessment-v1

## 1. Overall Assessment
- Overall status
- Short strategic summary
- Biggest limiting factor

## 2. Major Strengths
- Evidence-backed strengths only

## 3. Major Weaknesses
- Evidence-backed weaknesses only

## 4. Element Coverage
- Strongest elements
- Weakest elements
- Important gaps

## 5. Roster Assessment
- Character depth
- Role coverage
- Variant or progression limitations where relevant

## 6. Weapons / Grid Assessment
- Current grid coverage
- Important structural strengths or weaknesses

## 7. Summon Assessment
- Current summon coverage
- Relevant limitations

## 8. Progression Bottlenecks
- Only material bottlenecks

## 9. Highest-Impact Priorities
- Ranked near-term priorities

## 10. Uncertainties
- Missing or untracked data
- External game-knowledge uncertainty

Do not require an exact MC class, frontline, backline, full weapon-grid reconstruction, full summon loadout, or turn-by-turn execution unless the user explicitly asks for those details.`
);

const teamBuildContract = contract(
  'team-build-v1',
  ['Recommendation Summary', 'MC / Mainhand Setup', 'Team Composition', 'Weapon Grid', 'Summon Setup', 'Tactical Execution & Failure Points', 'Immediate Upgrade Priorities', 'Uncertainties & Assumptions'],
  ['Alternative build'],
  [],
  [],
  `RESPONSE CONTRACT: team-build-v1

## 1. Recommendation Summary
- Target
- Approach
- Status: Can run now / Needs adjustments / Not currently feasible
- Primary constraint

## 2. MC / Mainhand Setup
- Class
- Mainhand
- Relevant MC skills
- Why it fits

## 3. Team Composition

### Frontline
1.
2.
3.

### Backline
4.
5.

For every recommended character include the exact variant, role, and account-derived reason.

## 4. Weapon Grid

### Mainhand

### Basic Slots

### Extra Slots

Preserve canonical slot indices. Label suggested slots CURRENT, CHANGE, or FUTURE.

## 5. Summon Setup
- Main summon
- Sub summons
- Friend summon assumption
- Build or aura classification where supportable

## 6. Tactical Execution & Failure Points
- Full Auto behavior
- Sustain, mitigation, debuffs, dispels, and stability
- Major failure conditions

## 7. Immediate Upgrade Priorities

## 8. Uncertainties & Assumptions`
);

const gridReviewContract = contract(
  'grid-review-v1',
  ['Grid Verdict', 'Current Grid Review', 'Highest-Impact Changes', 'Grid Synergy / Structural Issues', 'Summon / Team Interaction', 'Upgrade Priorities', 'Uncertainties'],
  ['Alternative grid'],
  ['full_team_rebuild', 'exact_frontline', 'exact_backline'],
  ['## 3. Team Composition', '### Frontline', '### Backline'],
  `RESPONSE CONTRACT: grid-review-v1

## 1. Grid Verdict
- Overall assessment
- Build classification if supportable
- Primary strength
- Primary weakness

## 2. Current Grid Review

### Mainhand
- Current weapon
- Assessment

### Basic Slots
For each relevant slot include canonical slot index, current weapon, role or issue, and keep or replace.

### Extra Slots
Use the same slot-level structure.

## 3. Highest-Impact Changes
For each change use CURRENT, CHANGE, or FUTURE and explain the expected benefit.

## 4. Grid Synergy / Structural Issues
- Duplicate concerns
- Highlander validity if relevant
- Progression limitations
- Missing weapon roles

## 5. Summon / Team Interaction
Only where relevant.

## 6. Upgrade Priorities

## 7. Uncertainties

Evaluate the existing grid and prefer minimal, evidence-backed changes. Do not require a character-team rebuild unless the user requests one.`
);

const progressionReviewContract = contract(
  'progression-review-v1',
  ['Progression Summary', 'Highest-Priority Improvements', 'Element-Specific Gaps', 'Roster Progression', 'Weapon / Grid Progression', 'Summon Progression', 'Future Acquisition Opportunities', 'Suggested Order of Operations', 'Uncertainties'],
  ['Example build illustrating a capability gap'],
  ['turn_by_turn_execution', 'full_combat_plan'],
  ['## 6. Tactical Execution & Failure Points'],
  `RESPONSE CONTRACT: progression-review-v1

## 1. Progression Summary
- Current account stage
- Main bottleneck

## 2. Highest-Priority Improvements
Rank only meaningful priorities.

## 3. Element-Specific Gaps
Only where supported by account data.

## 4. Roster Progression
- Owned-character progression
- Eternal and Evoker progression
- Role gaps

## 5. Weapon / Grid Progression
- Weak or incomplete grids
- Progression bottlenecks
- Current-resource improvements

## 6. Summon Progression
Where relevant.

## 7. Future Acquisition Opportunities
Only when the projection policy intentionally includes unowned entities. Label every unowned option FUTURE.

## 8. Suggested Order of Operations
Give a dependency-aware progression sequence.

## 9. Uncertainties`
);

export const AI_TASKS: Record<AiTaskMode, AiTaskDefinition> = {
  account_assessment: { mode: 'account_assessment', description: 'Evaluate the current account holistically.', projectionPolicy: ownedRelevantPolicy, responseContract: accountAssessmentContract, summaryPolicy: accountSummaryPolicy },
  team_build: { mode: 'team_build', description: 'Produce or improve a playable team for a defined objective.', projectionPolicy: ownedRelevantPolicy, responseContract: teamBuildContract, summaryPolicy: teamSummaryPolicy },
  grid_review: { mode: 'grid_review', description: 'Analyze an existing grid or recommend owned-resource grid changes.', projectionPolicy: ownedRelevantPolicy, responseContract: gridReviewContract, summaryPolicy: gridSummaryPolicy },
  progression_review: { mode: 'progression_review', description: 'Identify account progression priorities and missing capabilities.', projectionPolicy: broaderProgressionPolicy, responseContract: progressionReviewContract, summaryPolicy: progressionSummaryPolicy }
};

export function getAiTaskDefinition(mode: string): AiTaskDefinition {
  if (!AI_TASK_MODES.includes(mode as AiTaskMode)) throw new Error(`Unsupported AI task mode: ${mode}`);
  return AI_TASKS[mode as AiTaskMode];
}

export function resolveTaskProjectionPolicy(evalCase: EvalCase): ProjectionPolicy {
  return evalCase.expectedInvariants.projectionPolicy ?? getAiTaskDefinition(evalCase.taskMode).projectionPolicy;
}
