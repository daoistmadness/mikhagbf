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

export function buildFullPrompt(opts: PromptBuildOptions, jsonExport: string) {
  validatePromptBuildOptions(opts);
  const isFastNames = opts.promptDetail === 'fast-names-only';
  const isCharsOnly = opts.promptDetail === 'characters-only';
  let warningPrefix = '';
  if (isFastNames) {
    warningPrefix = '[LIMITATION WARNING] This is a fast names-only payload. Level, awakening, and readiness data are omitted.\n\n';
  } else if (isCharsOnly) {
    warningPrefix = '[LIMITATION WARNING] This payload contains characters only. Weapons, summons, and grid setups are omitted.\n\n';
  }

  return `${warningPrefix}${role}\n\n=== USER QUESTION ===\n${opts.userQuestion || getQuestionPlaceholder(opts.intent, opts.element)}\n\n=== ACCOUNT DATA (EXPORT V2.2.0) ===\n${jsonExport}`;
}
