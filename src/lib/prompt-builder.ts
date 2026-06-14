export type PromptIntent = 'analyze' | 'build-fa-team' | 'improve-team' | 'review-grid' | 'next-upgrades' | 'custom' | 'account-audit';
export type PromptModel = 'openai' | 'gemini' | 'claude' | 'grok' | 'universal';

export interface PromptBuildOptions {
  intent: PromptIntent;
  model: PromptModel;
  scope?: string;
  element?: string;
  userQuestion?: string;
  promptOptimized?: boolean;
  includeUnownedCharacters?: boolean;
  format?: 'default' | 'compact';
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
  const element = opts.element ?? '';
  const question = opts.userQuestion?.trim() || getQuestionPlaceholder(opts.intent, element, Boolean(element));
  const scopeSection = [
    `Export scope: ${opts.scope ?? 'Roster export'}`,
    element ? `Element filter: ${element}` : null,
    opts.promptOptimized ? 'Payload mode: prompt_optimized=true' : null
  ].filter(Boolean).join('\n');

  return [
    scopeSection,
    '',
    'User question:',
    question,
    '',
    'Required sectioned markdown output:',
    buildIntentInstructions(opts.intent),
    '',
    'Roster JSON:',
    '```json',
    rosterJson,
    '```'
  ].join('\n');
}

export function buildFullPrompt(rosterJson: string, opts: PromptBuildOptions) {
  const element = opts.element ?? '';
  const question = opts.userQuestion?.trim() || getQuestionPlaceholder(opts.intent, element, Boolean(element));
  const scopeSection = [
    `Export scope: ${opts.scope ?? 'Roster export'}`,
    element ? `Element filter: ${element}` : null,
    opts.promptOptimized ? 'Payload mode: prompt_optimized=true' : null
  ].filter(Boolean).join('\n');
  const coreRules = buildCoreRules(
    opts.intent,
    opts.includeUnownedCharacters ?? true,
    opts.format ?? 'default',
    opts.userQuestion ?? ''
  );
  const intentInstructions = buildIntentInstructions(opts.intent);

  return buildModelWrapper(opts.model, coreRules, intentInstructions, scopeSection, question, rosterJson);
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
