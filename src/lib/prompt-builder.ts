export type PromptIntent = 'analyze' | 'build-fa-team' | 'improve-team' | 'review-grid' | 'next-upgrades' | 'custom' | 'account-audit';
export type PromptModel = 'openai' | 'gemini' | 'claude' | 'grok' | 'universal';
export type PromptDetail = 'full' | 'compact' | 'fast-names-only' | 'characters-only';
export const GBF_ELEMENTS = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
export type GbfElement = (typeof GBF_ELEMENTS)[number];
export type FaTeamCoverage = 'single' | 'all';

export interface PromptBuildOptions {
  intent: PromptIntent;
  model: PromptModel;
  scope?: string;
  element?: GbfElement | string;
  faTeamCoverage?: FaTeamCoverage;
  userQuestion?: string;
  promptOptimized?: boolean;
  includeUnownedCharacters?: boolean;
  format?: 'default' | 'compact';
  promptDetail?: PromptDetail;
}

const role = 'You are an expert Granblue Fantasy tactical advisor specializing in Full Auto team building, grid optimization, and account progression for endgame content.';

export function getQuestionPlaceholder(intent: PromptIntent, element = '', hasElement = Boolean(element)) {
  switch (intent) {
    case 'account-audit':
    case 'analyze':
      return 'What are the strengths and weaknesses of my account?';
    case 'build-fa-team':
      return `Build my best ${element || '[element]'} Full Auto team using only owned units.${hasElement ? '' : ' (select an element above first)'}`;
    case 'improve-team':
      return `Review my ${element || '[element]'} team and suggest safer FA improvements.${hasElement ? '' : ' (select an element above first)'}`;
    case 'review-grid':
      return `Analyze my ${element || '[element]'} grid and suggest improvements.${hasElement ? '' : ' (select an element above first)'}`;
    case 'next-upgrades':
      return `What should I prioritize farming next for ${element || '[element]'} progression?${hasElement ? '' : ' (select an element above first)'}`;
    case 'custom':
      return 'Ask anything about your roster...';
  }
}

export function validatePromptBuildOptions(opts: PromptBuildOptions) {
  const coverage = opts.faTeamCoverage ?? 'single';
  if (opts.intent === 'build-fa-team' && coverage === 'single' && !GBF_ELEMENTS.includes(opts.element as GbfElement)) {
    throw new Error('A valid element is required for single-element Full Auto team prompts.');
  }
}

export function buildSystemPrompt(opts: PromptBuildOptions) {
  return [
    role,
    '',
    'Rules:',
    buildCoreRules(
      opts.intent,
      opts.includeUnownedCharacters ?? true,
      opts.format ?? 'default',
      opts.userQuestion ?? ''
    )
  ].join('\n');
}

export function buildUserBlock(rosterJson: string, opts: PromptBuildOptions) {
  validatePromptBuildOptions(opts);
  const element = opts.element ?? '';
  const isAllElementFa = opts.intent === 'build-fa-team' && opts.faTeamCoverage === 'all';
  const question = opts.userQuestion?.trim() || (isAllElementFa
    ? 'Review my complete account and build Full Auto recommendations for Fire, Water, Earth, Wind, Light, and Dark in one combined response.'
    : getQuestionPlaceholder(opts.intent, element, Boolean(element)));
  const promptDetail = opts.promptDetail ?? 'full';
  const promptPayload = buildPromptPayloadJson(rosterJson, opts);
  const scopeSection = [
    `Export scope: ${opts.scope ?? 'Roster export'}`,
    isAllElementFa ? 'Full Auto coverage: all six elements' : element ? `Element filter: ${element}` : null,
    promptDetail !== 'full' ? `Prompt detail: ${buildPromptDetailLabel(promptDetail)}` : null,
    buildPromptDetailWarning(promptDetail),
    opts.promptOptimized ? 'Payload mode: prompt_optimized=true' : null
  ].filter(Boolean).join('\n');

  return [
    scopeSection,
    '',
    'User question:',
    question,
    '',
    'Required sectioned markdown output:',
    isAllElementFa ? buildAllElementFaInstructions(promptDetail) : buildIntentInstructions(opts.intent),
    '',
    'Roster JSON:',
    '```json',
    promptPayload,
    '```'
  ].join('\n');
}

export function buildFullPrompt(rosterJson: string, opts: PromptBuildOptions) {
  validatePromptBuildOptions(opts);
  const element = opts.element ?? '';
  const isAllElementFa = opts.intent === 'build-fa-team' && opts.faTeamCoverage === 'all';
  const question = opts.userQuestion?.trim() || (isAllElementFa
    ? 'Review my complete account and build Full Auto recommendations for Fire, Water, Earth, Wind, Light, and Dark in one combined response.'
    : getQuestionPlaceholder(opts.intent, element, Boolean(element)));
  const promptDetail = opts.promptDetail ?? 'full';
  const promptPayload = buildPromptPayloadJson(rosterJson, opts);
  const scopeSection = [
    `Export scope: ${opts.scope ?? 'Roster export'}`,
    isAllElementFa ? 'Full Auto coverage: all six elements' : element ? `Element filter: ${element}` : null,
    promptDetail !== 'full' ? `Prompt detail: ${buildPromptDetailLabel(promptDetail)}` : null,
    buildPromptDetailWarning(promptDetail),
    opts.promptOptimized ? 'Payload mode: prompt_optimized=true' : null
  ].filter(Boolean).join('\n');
  const baseCoreRules = buildCoreRules(
    opts.intent,
    opts.includeUnownedCharacters ?? true,
    opts.format ?? 'default',
    opts.userQuestion ?? ''
  );
  const coreRules = isAllElementFa ? `${baseCoreRules}\n${buildAllElementFaRules()}` : baseCoreRules;
  const intentInstructions = buildIntentInstructions(opts.intent);
  const instructions = isAllElementFa ? buildAllElementFaInstructions(promptDetail) : intentInstructions;

  return buildModelWrapper(opts.model, coreRules, instructions, scopeSection, question, promptPayload);
}

export function buildPromptDetailLabel(detail: PromptDetail) {
  switch (detail) {
    case 'full':
      return 'Full detail';
    case 'compact':
      return 'Compact';
    case 'fast-names-only':
      return 'Fast names only';
    case 'characters-only':
      return 'Characters only';
    default:
      return detail;
  }
}

export function buildPromptDetailWarning(detail: PromptDetail) {
  switch (detail) {
    case 'fast-names-only':
      return 'This is a fast names-only payload. Grid readiness cannot be reliably verified, exact owned-copy recommendations may be unavailable, and the generated result should be treated as a roster-level suggestion.';
    case 'characters-only':
      return 'This payload is for character brainstorming only. Only character lineups can be suggested; grid, mainhand, and summon recommendations cannot be validated, and Full Auto readiness cannot be established from character names alone.';
    default:
      return '';
  }
}

export function buildPromptPayloadJson(rosterJson: string, opts: PromptBuildOptions) {
  const promptDetail = opts.promptDetail ?? 'full';
  const isAllElementFa = opts.intent === 'build-fa-team' && opts.faTeamCoverage === 'all';
  if (promptDetail === 'full') {
    return rosterJson;
  }

  let payload: any;
  try {
    payload = JSON.parse(rosterJson);
  } catch {
    return rosterJson;
  }

  const selectedElement = isAllElementFa ? null : resolveSelectedElement(payload, opts.element);

  if (promptDetail === 'compact') {
    return JSON.stringify(
      isAllElementFa
        ? buildAllElementCompactPromptPayload(payload)
        : buildCompactPromptPayload(payload, selectedElement, opts.userQuestion ?? ''),
      null,
      2
    );
  }

  if (promptDetail === 'fast-names-only') {
    return JSON.stringify(buildFastNamesOnlyPromptPayload(payload, selectedElement), null, 2);
  }

  if (promptDetail === 'characters-only') {
    return JSON.stringify(buildCharactersOnlyPromptPayload(payload, selectedElement), null, 2);
  }

  return rosterJson;
}

function buildCoreRules(
  intent: PromptIntent,
  includeUnownedCharacters: boolean = true,
  format: 'default' | 'compact' = 'default',
  userQuestion = ''
) {
  const rules = [
    '1. Ownership authority',
    '- Only recommend characters, weapons, or summons marked `is_owned: true`.',
    '- If the payload includes unowned registry rows, treat them as reference only.',
    '- Never suggest an unowned item as an actionable recommendation.',
    '',
    '2. Copy-state authority',
    '- For weapons and summons, respect `copies`, `quantity`, `stars`, `awakening_type`, `awakening_level`, and `transcendence_level`.',
    '- Treat `transcendence_level` as separate from uncap stars. Non-zero stages materially affect Dark Opus, Ultima, and Primal summon value.',
    '- Do not invent additional copies.',
    '- Do not assume a weapon or summon can be uncapped unless the payload proves the copies/resources exist.',
    '- Mention when an upgrade requires future farming.',
    '',
    '3. QoL fields and user-authored context',
    '- Schema 2.2.0 includes user-authored QoL fields for roster interpretation.',
    '- Treat `is_favorite` as a user preference signal, not proof of objective meta priority.',
    '- Treat `emp_notes`, `ring_earring_notes`, and `role_tags` as user-authored planning context. Cite them separately from game mechanics.',
    '- Treat character `level`, `awakening_type`, and `awakening_level` as readiness signals for owned units.',
    '- If `summary.payload_stats.all_characters_level_zero` is `true`, treat all character `level`, `awakening_type`, and `awakening_level` fields as unpopulated. Do not use them as readiness or investment signals. State this data gap explicitly rather than inferring character investment from zero values.',
    '- Treat weapon `skill_level`, `plus_marks`, and `ax_skills` as copy-specific readiness signals.',
    '- Treat summon `plus_marks` and `sub_aura_relevance` as copy-specific readiness and sub-aura planning signals.',
    '',
    '4. Character identity and variants',
    '- Treat `characters.name` as canonical.',
    '- Variant names are distinct units.',
    '- Example: `Alexiel (Grand)` and `Alexiel (Summer)` are not interchangeable.',
    '- Do not collapse variants to a base name.',
    '',
    '5. Team completeness',
    '- Inspect `teams[element].is_complete`.',
    '- If false, inspect `missing_setup`.',
    '- Do not call an incomplete team ready.',
    '- Recommend exactly what is missing: MC class, MC skills, frontline, backline, grid link, etc.',
    '',
    '6. Highlander logic',
    '- Highlander checks are optional and grid-controlled.',
    '- Only evaluate or warn about Highlander when the exported grid has `highlander.enabled: true`.',
    '- When Highlander is disabled or absent, do not warn about duplicate weapon names and do not assume Earth/Caim requires Highlander.',
    '- If Caim is owned but Highlander is disabled, you may mention Highlander as an optional Earth strategy, but do not frame it as mandatory.',
    '- When Highlander is enabled, evaluate duplicate weapon names across basic and extra weapon slots. Ignore Mainhand unless the export explicitly says otherwise.',
    '',
    '8. Grid and summon reasoning',
    '- Review weapon slots by role, not only raw power.',
    '- Identify weak slots.',
    '- Give upgrade priority order.',
    '- For summons, separate main summon, sub summons, and sub-aura summons if the payload supports it.',
    '',
    '9. Recurring tasks',
    '- Use `recurring_tasks` when relevant.',
    '- Identify pending daily, weekly, and monthly tasks that support the recommended upgrade path.',
    '- Do not overfocus on tasks if the user asks only for a team composition.',
    '',
    '10. Honesty and uncertainty',
    '- If the payload lacks information, say what is missing.',
    '- Do not hallucinate current GBF meta details as if they are in the JSON.',
    '- Clearly label general GBF knowledge versus data confirmed from the export.',
    '',
    '11. Truncation and incomplete payloads',
    '- Verify if the payload is truncated (e.g., cuts off mid-array or ends abruptly).',
    '- Check if `payload_stats.total_owned_weapons` is less than 60 while the user rank is 150 or higher. If either condition is met, output an explicit warning stating that the roster payload appears incomplete or sparse, and guide the user to run their browser-side sync tool to populate their inventory.',
    '',
    '12. Null grid and empty weapons check',
    '- Before performing grid or weapon reviews, verify if the grid object is null or if the `referenced_weapons` array is empty.',
    '- If so, immediately halt the grid review and instruct the user to configure a grid first in the application.',
    '',
    '13. Summon aura validation (Pendulum vs. Teluma)',
    '- Before recommending specific Dark Opus (Pendulums) or Ultima (Teluma) key alterations, check the active summon aura archetypes.',
    '- Distinguish between Primal (Optimus) boosting auras (Zephyrus, Hades, Titan, Agni, Varuna, Zeus) and Omega/Magna boosting auras (Yggdrasil Omega, Leviathan Omega, etc.). Ensure your recommendations for keys align with the active boosting aura type.'
  ];

  if (includeUnownedCharacters === false) {
    rules.splice(4, 0, '- This export excludes unowned character registry rows. Only owned characters (`is_owned: true`) are present in the `characters` array. Do not infer collection gaps or missing units from the absence of a character in this export — the unowned registry was intentionally omitted to reduce payload size.');
  }

  if (shouldIncludeFullAutoRules(intent, userQuestion)) {
    const insertIndex = rules.findIndex((line) => line === '8. Grid and summon reasoning');
    rules.splice(
      insertIndex >= 0 ? insertIndex : rules.length,
      0,
      '',
      '7. Full Auto reliability',
      '- Prioritize consistency over burst.',
      '- Favor sustain, defensive utility, debuff handling, dispel access, substitute/tank tools, veil/clarity, and auto-activation.',
      '- Clearly separate Full Auto recommendations from manual/burst recommendations.',
      ''
    );
  }

  if (intent === 'build-fa-team' || intent === 'review-grid') {
    rules.push(
      '',
      '14. Null key skill priority warning',
      '- For any Dark Opus, Ultima, or Draconic weapon in the grid, inspect `key_skill_2` and `key_skill_3`. If either is `null`, flag this as a priority fix, not a minor note.',
      '- A Dark Opus without pendulum/teluma keys and an Ultima without type and proficiency keys operate at significantly reduced effectiveness. Name the specific weapon and state which key category is absent: pendulum vs teluma for Opus/Draconic; weapon-type key plus proficiency key for Ultima.'
    );
  }

  if (format === 'compact') {
    rules.push(
      '',
      '15. Compact export resolution',
      '- This export uses compact format. Grid weapon slots contain `weapon_id` (integer) instead of an inline `weapon` object. Grid summon slots contain `summon_id` (integer) instead of an inline `summon` object.',
      '- Resolve weapon details by matching `weapon_id` against the top-level `weapons` array (`weapons[n].id`). Resolve summon details by matching `summon_id` against the top-level `summons` array (`summons[n].id`). Slots where `weapon_id` or `summon_id` is `null` are unequipped.',
      '- If a compact slot is missing from the top-level lookup arrays, fall back to the inline weapon or summon object for that slot.'
    );
  }

  return rules.join('\n');
}

function buildAllElementFaRules() {
  return [
    '',
    '16. All-element Full Auto coverage',
    '- Build immediately usable teams from proven owned characters first.',
    '- Recommend owned weapon and summon adjustments before future acquisitions.',
    '- Clearly distinguish current recommendations from future upgrade targets.',
    '- Do not treat unowned characters as selectable team members.',
    '- Do not treat registry-only weapons or summons as owned.',
    '- Do not invent weapon coefficients, summon aura values, HP, damage, caps, survival thresholds, material costs, or unlisted copy state.',
    '- Do not claim Full Auto mechanics are guaranteed when the export lacks the required character skill details. Mark such reasoning as conditional.',
    '- Do not recommend the same unique resource in conflicting simultaneous setups without identifying the conflict.',
    '- When no complete setup can be proven, provide the best partial lineup and explain exactly what data or ownership is missing.',
    '- Assess Fire, Water, Earth, Wind, Light, and Dark independently from the supplied data.'
  ].join('\n');
}

const combatElements = GBF_ELEMENTS;
type CombatElement = GbfElement;

function resolveSelectedElement(payload: any, explicitElement?: string) {
  if (explicitElement && combatElements.includes(explicitElement as CombatElement)) {
    return explicitElement as CombatElement;
  }

  if (typeof payload?.element === 'string' && combatElements.includes(payload.element as CombatElement)) {
    return payload.element as CombatElement;
  }

  if (typeof payload?.team?.element === 'string' && combatElements.includes(payload.team.element as CombatElement)) {
    return payload.team.element as CombatElement;
  }

  if (typeof payload?.grid?.element === 'string' && combatElements.includes(payload.grid.element as CombatElement)) {
    return payload.grid.element as CombatElement;
  }

  for (const element of combatElements) {
    if (Array.isArray(payload?.characters) && payload.characters.some((character: any) => character.element === element)) {
      return element;
    }
    if (payload?.teams?.[element]?.length) {
      return element;
    }
    if (payload?.grids?.[element]?.length) {
      return element;
    }
  }

  return null;
}

function getAllTeams(payload: any) {
  if (Array.isArray(payload?.teams)) return payload.teams;
  if (payload?.teams && typeof payload.teams === 'object') {
    return combatElements.flatMap((element) => (Array.isArray(payload.teams[element]) ? payload.teams[element] : []));
  }
  return [];
}

function getAllGrids(payload: any) {
  if (Array.isArray(payload?.grids)) return payload.grids;
  if (payload?.grids && typeof payload.grids === 'object') {
    return combatElements.flatMap((element) => (Array.isArray(payload.grids[element]) ? payload.grids[element] : []));
  }
  return [];
}

function resolveSelectedTeam(payload: any, element: CombatElement | null, selectedGrid: any) {
  if (payload?.team && (!element || payload.team.element === element)) {
    return payload.team;
  }

  const teams = getAllTeams(payload).filter((team: any) => !element || team.element === element);
  if (selectedGrid) {
    const linked = teams.find((team: any) => team.linked_grid_id === selectedGrid.id);
    if (linked) return linked;
  }

  return teams[0] ?? null;
}

function resolveSelectedGrid(payload: any, element: CombatElement | null, selectedTeam: any) {
  if (payload?.grid && (!element || payload.grid.element === element)) {
    return payload.grid;
  }

  const grids = getAllGrids(payload).filter((grid: any) => !element || grid.element === element);
  if (selectedTeam?.linked_grid_id != null) {
    const linked = grids.find((grid: any) => grid.id === selectedTeam.linked_grid_id);
    if (linked) return linked;
  }

  return grids[0] ?? null;
}

function resolveReferencedIds(grid: any, kind: 'weapon' | 'summon') {
  const ids = new Set<number>();
  if (!grid) return ids;

  const slots = kind === 'weapon' ? grid.weapons : grid.summons;
  if (!slots || typeof slots !== 'object') return ids;

  for (const group of Object.values(slots) as any[]) {
    if (!Array.isArray(group)) continue;
    for (const slot of group) {
      const id = kind === 'weapon' ? slot?.weapon_id ?? slot?.weapon?.id : slot?.summon_id ?? slot?.summon?.id;
      if (typeof id === 'number') {
        ids.add(id);
      }
    }
  }

  return ids;
}

function getReferencedRegistryItems(payload: any, ids: Set<number>, kind: 'weapon' | 'summon') {
  const source = kind === 'weapon'
    ? (Array.isArray(payload?.weapons) ? payload.weapons : Array.isArray(payload?.referenced_weapons) ? payload.referenced_weapons : [])
    : (Array.isArray(payload?.summons) ? payload.summons : Array.isArray(payload?.referenced_summons) ? payload.referenced_summons : []);
  const itemsById = new Map<number, any>();
  for (const item of source) {
    if (item && typeof item.id === 'number') {
      itemsById.set(item.id, item);
    }
  }
  return Array.from(ids).map((id) => itemsById.get(id)).filter(Boolean);
}

function buildCompactPromptPayload(payload: any, selectedElement: CombatElement | null, userQuestion: string) {
  const selectedGrid = resolveSelectedGrid(payload, selectedElement, null);
  const selectedTeam = resolveSelectedTeam(payload, selectedElement, selectedGrid);
  const grid = selectedGrid ? selectedGrid : null;
  const team = selectedTeam ? selectedTeam : null;
  const characters = buildCompactCharacters(payload, selectedElement, team);
  const weaponIds = resolveReferencedIds(grid, 'weapon');
  const summonIds = resolveReferencedIds(grid, 'summon');
  const weapons = getReferencedRegistryItems(payload, weaponIds, 'weapon');
  const summons = getReferencedRegistryItems(payload, summonIds, 'summon');
  const recurringTasks = buildRelevantRecurringTasks(payload.recurring_tasks, userQuestion);

  return {
    meta: payload?.meta ?? null,
    profile: payload?.profile ?? null,
    readiness_summary: payload?.readiness_summary ?? null,
    element: selectedElement,
    grid,
    team,
    characters,
    weapons,
    summons,
    summary: {
      payload_stats: payload?.summary?.payload_stats ?? null
    },
    ...(recurringTasks ? { recurring_tasks: recurringTasks } : {})
  };
}

function buildFastNamesOnlyPromptPayload(payload: any, selectedElement: CombatElement | null) {
  const selectedGrid = resolveSelectedGrid(payload, selectedElement, null);
  const selectedTeam = resolveSelectedTeam(payload, selectedElement, selectedGrid);
  const characters = buildNameOnlyCharacters(payload, selectedElement, selectedTeam);
  const weaponIds = resolveReferencedIds(selectedGrid, 'weapon');
  const summonIds = resolveReferencedIds(selectedGrid, 'summon');
  const weapons = getReferencedRegistryItems(payload, weaponIds, 'weapon').map((weapon: any) => ({
    name: weapon?.name ?? null,
    element: weapon?.element ?? null,
    type: weapon?.type ?? null,
    series: weapon?.series ?? null
  }));
  const summons = getReferencedRegistryItems(payload, summonIds, 'summon').map((summon: any) => ({
    name: summon?.name ?? null,
    element: summon?.element ?? null,
    series: summon?.series ?? null
  }));

  return {
    meta: payload?.meta ?? null,
    element: selectedElement,
    grid: selectedGrid
      ? {
          name: selectedGrid.name ?? null,
          element: selectedGrid.element ?? null,
          category: selectedGrid.category ?? null,
          weapons: buildNameOnlyGridSlots(selectedGrid?.weapons),
          summons: buildNameOnlyGridSlots(selectedGrid?.summons)
        }
      : null,
    team: selectedTeam
      ? {
          name: selectedTeam.name ?? null,
          element: selectedTeam.element ?? null,
          characters: Array.isArray(selectedTeam.characters)
            ? selectedTeam.characters.map((character: any) => ({
                character_name: character?.character_name ?? null,
                element: character?.element ?? null,
                slot_index: character?.slot_index ?? null
              }))
            : []
        }
      : null,
    characters,
    weapons,
    summons
  };
}

function buildAllElementCompactPromptPayload(payload: any) {
  return {
    meta: payload?.meta ?? null,
    profile: payload?.profile ?? null,
    readiness_summary: payload?.readiness_summary ?? null,
    characters: Array.isArray(payload?.characters) ? payload.characters.filter((character: any) => character?.is_owned) : [],
    weapons: Array.isArray(payload?.weapons) ? payload.weapons : [],
    summons: Array.isArray(payload?.summons) ? payload.summons : [],
    grids: payload?.grids ?? null,
    teams: payload?.teams ?? null,
    summary: {
      payload_stats: payload?.summary?.payload_stats ?? null
    }
  };
}

function buildCharactersOnlyPromptPayload(payload: any, selectedElement: CombatElement | null) {
  const selectedTeam = resolveSelectedTeam(payload, selectedElement, null);
  const characters = buildNameOnlyCharacters(payload, selectedElement, selectedTeam);

  return {
    meta: payload?.meta ?? null,
    element: selectedElement,
    team: selectedTeam
      ? {
          name: selectedTeam.name ?? null,
          element: selectedTeam.element ?? null,
          characters: Array.isArray(selectedTeam.characters)
            ? selectedTeam.characters.map((character: any) => ({
                character_name: character?.character_name ?? null,
                element: character?.element ?? null,
                slot_index: character?.slot_index ?? null
              }))
            : []
        }
      : null,
    characters
  };
}

function buildCompactCharacters(payload: any, selectedElement: CombatElement | null, selectedTeam: any) {
  const characters = Array.isArray(payload?.characters) ? payload.characters : [];
  const byId = new Map<number, any>();

  for (const character of characters) {
    if (!character || typeof character.id !== 'number') continue;
    if (selectedElement && character.element === selectedElement && character.is_owned) {
      byId.set(character.id, character);
    }
  }

  if (selectedTeam?.characters?.length) {
    const teamCharacterIds = new Set(
      selectedTeam.characters
        .map((character: any) => character?.character_id)
        .filter((id: any): id is number => typeof id === 'number')
    );
    for (const character of characters) {
      if (!character || typeof character.id !== 'number') continue;
      if (teamCharacterIds.has(character.id) && character.is_owned) {
        byId.set(character.id, character);
      }
    }
  }

  return Array.from(byId.values());
}

function buildNameOnlyCharacters(payload: any, selectedElement: CombatElement | null, selectedTeam: any) {
  const characters = Array.isArray(payload?.characters) ? payload.characters : [];
  const byId = new Map<number, any>();

  for (const character of characters) {
    if (!character || typeof character.id !== 'number') continue;
    const isOwnedSelectedElement = !selectedElement || (character.element === selectedElement && character.is_owned);
    if (isOwnedSelectedElement) {
      byId.set(character.id, {
        name: character.name ?? null,
        element: character.element ?? null,
        version: character.version ?? null,
        is_owned: Boolean(character.is_owned)
      });
    }
  }

  if (selectedTeam?.characters?.length) {
    const teamCharacterIds = new Set(
      selectedTeam.characters
        .map((character: any) => character?.character_id)
        .filter((id: any): id is number => typeof id === 'number')
    );
    for (const character of characters) {
      if (!character || typeof character.id !== 'number') continue;
      if (teamCharacterIds.has(character.id) && character.is_owned) {
        byId.set(character.id, {
          name: character.name ?? null,
          element: character.element ?? null,
          version: character.version ?? null,
          is_owned: true
        });
      }
    }
  }

  return Array.from(byId.values());
}

function buildNameOnlyGridSlots(groups: any) {
  if (!groups || typeof groups !== 'object') return {};

  const slots: Record<string, any[]> = {};
  for (const [groupName, groupSlots] of Object.entries(groups)) {
    slots[groupName] = Array.isArray(groupSlots)
      ? groupSlots.map((slot: any) => ({
          slot_index: slot?.slot_index ?? slot?.slotIndex ?? null,
          slot_type: slot?.slot_type ?? slot?.slotType ?? null,
          weapon_name: slot?.weapon?.name ?? slot?.weapon_name ?? null,
          summon_name: slot?.summon?.name ?? slot?.summon_name ?? null
        }))
      : [];
  }

  return slots;
}

function buildRelevantRecurringTasks(recurringTasks: any, userQuestion: string) {
  const normalized = userQuestion.toLowerCase();
  const wantsChecklist = /\b(checklist|check list|farm|farming|upgrade|upgrades|materials|material|progression)\b/.test(normalized);
  if (!wantsChecklist || !recurringTasks) return null;

  const summary = recurringTasks.summary ?? null;
  const filtered: Record<string, any> = {};
  for (const key of ['daily', 'weekly', 'monthly'] as const) {
    const value = recurringTasks[key];
    if (Array.isArray(value)) {
      filtered[key] = value.filter((task: any) => !task?.status?.is_completed && !task?.status?.skipped);
    }
  }

  return {
    ...(recurringTasks.generated_at ? { generated_at: recurringTasks.generated_at } : {}),
    ...filtered,
    ...(summary ? { summary } : {})
  };
}

function shouldIncludeFullAutoRules(intent: PromptIntent, userQuestion: string) {
  if (intent !== 'build-fa-team' && intent !== 'improve-team') {
    return false;
  }

  const normalizedQuestion = userQuestion.toLowerCase();
  if (!normalizedQuestion) return true;

  return !/\b(burst review|burst|manual review|manual)\b/.test(normalizedQuestion);
}

function buildIntentInstructions(intent: PromptIntent) {
  switch (intent) {
    case 'build-fa-team':
    case 'improve-team':
      return [
        'Use this Full Auto team-building output structure:',
        '1. Summary recommendation',
        '2. Frontline',
        '3. Backline',
        '4. MC class and skills',
        '5. Weapon grid priorities',
        '6. Summon setup',
        '7. Why this works for Full Auto',
        '8. Weaknesses / failure points',
        '9. Next upgrades'
      ].join('\n');
    case 'review-grid':
      return [
        'Use this grid-review output structure:',
        '1. Current grid identity',
        '2. Strong slots',
        '3. Weak slots',
        '4. Duplicate/highlander issues',
        '5. Upgrade priority order',
        '6. Farm/trade checklist',
        '7. What not to invest in yet'
      ].join('\n');
    case 'next-upgrades':
      return [
        'Use this upgrade-planning output structure:',
        '1. Immediate wins',
        '2. Short-term goals',
        '3. Medium-term goals',
        '4. Long-term targets',
        '5. Recurring tasks to prioritize',
        '6. Avoid list'
      ].join('\n');
    case 'custom':
      return [
        'Use this custom-question output structure:',
        '- Answer the user\'s exact question first.',
        '- Then provide supporting evidence from the JSON.',
        '- Then provide next actions.'
      ].join('\n');
    case 'account-audit':
    case 'analyze':
      return [
        'Use this account-overview output structure:',
        '1. Account snapshot',
        '2. Strongest elements',
        '3. Weakest elements',
        '4. Best Full Auto options',
        '5. Grid bottlenecks',
        '6. Summon bottlenecks',
        '7. Recommended next 7 actions'
      ].join('\n');
  }
}

function buildFaElementOutputSection(element: GbfElement) {
  return [
    `### ${element} Full Auto Team`,
    '- Readiness status: choose exactly one of `Ready now`, `Usable with minor changes`, `Partial recommendation`, `Insufficient exported data`, or `Future target requiring unowned resources`.',
    '- Recommended MC class',
    '- Recommended MC skills',
    '- Frontline positions',
    '- Backline positions',
    '- Role of each character',
    '- Why the lineup works in Full Auto',
    '- Existing grid to use, when suitable',
    '- Minimal grid adjustments using owned weapons',
    '- Main and friend summon recommendations supported by the payload',
    '- Sub-summon recommendations supported by owned copy state',
    '- Owned substitutions',
    '- Missing requirements',
    '- Uncertainties or conditional conclusions'
  ].join('\n');
}

function buildAllElementFaInstructions(promptDetail: PromptDetail) {
  const detailLimitations = promptDetail === 'fast-names-only'
    ? [
        '',
        'Detail-level limitation:',
        '- This fast names-only payload may not prove grid readiness or exact owned-copy recommendations. Treat recommendations as roster-level suggestions.'
      ].join('\n')
    : promptDetail === 'characters-only'
      ? [
          '',
          'Detail-level limitation:',
          '- This characters-only payload cannot validate grids, mainhands, summons, owned weapon copies, owned summon copies, or Full Auto readiness. Suggest character lineups only and mark readiness as unproven.'
        ].join('\n')
      : '';

  return [
    'Produce one combined Full Auto recommendation response. Do not ask for six exports, do not create six files, and do not split this into six independent prompts.',
    '',
    '## Account-Level Findings',
    '- Strongest current elements',
    '- Weakest current elements',
    '- Major roster or setup gaps',
    '- Existing grids or teams that can be reused',
    '- Important characters or resources affecting multiple recommendations',
    '- Missing or unreliable account data',
    '- Any limitations caused by the selected prompt detail level',
    '',
    ...GBF_ELEMENTS.map(buildFaElementOutputSection).join('\n\n').split('\n'),
    '',
    '## Cross-Element Priority List',
    '- Highest-value account improvements',
    '- Which element should be improved first',
    '- Changes that benefit multiple elements',
    '- Existing incomplete grids or teams worth finishing',
    '- Future targets clearly separated from immediately usable setups',
    '- Do not invent material costs',
    detailLimitations
  ].filter(Boolean).join('\n');
}

function buildModelWrapper(
  model: PromptModel,
  coreRules: string,
  intentInstructions: string,
  scopeSection: string,
  question: string,
  jsonPayload: string
) {
  if (model === 'claude') {
    return [
      '<system>',
      role,
      '',
      'Follow the instruction hierarchy strictly. The roster JSON is the source of truth for ownership, copy state, team completeness, and grid state.',
      '',
      'Rules:',
      coreRules,
      '</system>',
      '',
      '<task>',
      scopeSection,
      '',
      'User question:',
      question,
      '',
      'Required sectioned markdown output:',
      intentInstructions,
      '</task>',
      '',
      '<roster_json>',
      '```json',
      jsonPayload,
      '```',
      '</roster_json>'
    ].join('\n');
  }

  if (model === 'openai') {
    return [
      'SYSTEM INSTRUCTIONS',
      role,
      'Optimized for OpenAI structured reasoning models. Ground every actionable recommendation in the roster schema and return concise markdown.',
      '',
      'Schema-grounding rules:',
      coreRules,
      '',
      'TASK',
      scopeSection,
      '',
      'User question:',
      question,
      '',
      'OUTPUT FORMAT',
      intentInstructions,
      '',
      'ROSTER JSON',
      '```json',
      jsonPayload,
      '```'
    ].join('\n');
  }

  if (model === 'gemini') {
    return [
      'ROLE',
      role,
      'Optimized for Gemini structured JSON reasoning. Use broad tactical reasoning, but cite exact payload fields when making recommendations.',
      '',
      'RULES',
      coreRules,
      '',
      'USER QUESTION',
      question,
      '',
      'ANALYSIS REQUIREMENTS',
      scopeSection,
      '',
      intentInstructions,
      '',
      'When recommending a change, reference the relevant JSON field or section such as `characters`, `teams`, `grids`, `copies`, `summary`, or `recurring_tasks`.',
      '',
      'JSON PAYLOAD',
      '```json',
      jsonPayload,
      '```'
    ].join('\n');
  }

  if (model === 'grok') {
    return [
      'MISSION',
      role,
      'Optimized for Grok as a fast second-opinion critique. Be direct, factual, and separate confirmed export data from general GBF knowledge.',
      '',
      'GROUNDING RULES',
      coreRules,
      '',
      'QUESTION',
      question,
      '',
      'DATA',
      scopeSection,
      '',
      '```json',
      jsonPayload,
      '```',
      '',
      'RESPONSE FORMAT',
      intentInstructions,
      '',
      'Include a short "Confirmed from JSON" subsection before any "General GBF knowledge" notes.'
    ].join('\n');
  }

  return [
    '# Role',
    role,
    '',
    '# Rules',
    coreRules,
    '',
    '# Question',
    scopeSection,
    '',
    question,
    '',
    '# Roster JSON',
    '```json',
    jsonPayload,
    '```',
    '',
    '# Required Output',
    intentInstructions
  ].join('\n');
}
