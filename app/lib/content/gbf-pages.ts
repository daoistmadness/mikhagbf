export type GbfTemplate = {
  markdown: string;
  fields: { name: string; explanation: string }[];
};

export type GbfPage = {
  slug: string;
  title: string;
  hubCategory: 'core' | 'workflow' | 'template';
  hubBadge: string;
  hubTitle: string;
  hubDescription: string;
  h1: string;
  intro: string;
  sections: { title: string; content: string }[];
  faq: { question: string; answer: string }[];
  indexable?: boolean;
  template?: GbfTemplate;
};

export const gbfPages: Record<string, GbfPage> = {
  'roster-planner': {
    slug: 'roster-planner',
    title: 'GBF Roster Planner | Ownership, Variants & Progression',
    hubCategory: 'core',
    hubBadge: 'Roster Setup',
    hubTitle: 'Roster Planner & Progression Tracker',
    hubDescription: 'Plan character ownership, variants, uncaps, notes, and readiness without confusing the public registry with your account state.',
    h1: 'GBF Roster Planner',
    intro: 'A roster plan is more useful when it records what your account owns, what still needs work, and why a character matters to a team. This guide explains the distinction between the shared character registry and your private copy and progression state.',
    sections: [
      {
        title: 'Start with ownership, not a wish list',
        content: 'The public character registry describes available rows, including a character name, element, and version. Your private roster layer records whether you own that row and the planning context around it. Begin by marking ownership, then add the next action: obtain, uncap, level, awaken, or evaluate for a team. This keeps a future target separate from a character you can actually place today.'
      },
      {
        title: 'Keep variants and progression distinguishable',
        content: 'Character variants are separate registry rows rather than one generic name. Preserve the version when writing notes so a useful observation does not accidentally apply to another row. For an owned character, the workspace can carry level, awakening type and level, EMP notes, ring or earring notes, role tags, favorite status, and free-form notes. These are account planning fields; they are not claims about the character’s objective strength.'
      },
      {
        title: 'Use a repeatable review loop',
        content: 'A practical loop is: mark the owned row, record the current progression state, link the character to a team role when relevant, identify the next missing resource, and revisit the note after testing. The app’s character list and progression fields are suited to this audit. A public guide can explain the workflow, but only your private workspace should contain your actual inventory and account-specific priorities.'
      },
      {
        title: 'Registry data is not user-owned data',
        content: 'Mikhagbf keeps synchronized registry rows separate from user-owned copy and progression state. That boundary matters when the registry is refreshed: a catalog update should not turn an unowned row into an owned character or overwrite your planning notes. It also means public pages can explain the model without exposing a roster, user ID, token, or session.'
      }
    ],
    faq: [
      { question: 'Does the planner tell me which characters are meta?', answer: 'No. It records ownership and planning context. Role tags, favorites, and notes are user-authored signals, not official rankings.' },
      { question: 'Why do two similar character names appear separately?', answer: 'The registry preserves character variants as separate rows so ownership and notes can stay attached to the exact version.' },
      { question: 'What should remain private?', answer: 'Your owned rows, progression values, notes, account profile, and exports remain private behind the Token + PIN workspace.' }
    ]
  },

  'weapon-grid-planner': {
    slug: 'weapon-grid-planner',
    title: 'GBF Weapon Grid Planner | Slot Index, Keys & Highlander Checks',
    hubCategory: 'core',
    hubBadge: 'Grid Setup',
    hubTitle: 'Weapon Grid Planner & Highlander Logic',
    hubDescription: 'Document mainhand, basic, and extra weapon slots with sparse slot indexes, exact copy references, key skills, and duplicate checks.',
    h1: 'GBF Weapon Grid Planner',
    intro: 'A grid note should let another person rebuild the layout without guessing which empty position was intentional. Mikhagbf models the mainhand separately from basic and extra slots, preserves slot indexes, and can associate a slot with an exact owned weapon copy when available.',
    sections: [
      {
        title: 'Write the three weapon regions explicitly',
        content: 'Record the Mainhand first, then list Basic slots and Extra slots as separate regions. Each basic or extra row has a slotIndex in the application model. Do not compress a sparse grid into a new sequence: if slotIndex 0 and slotIndex 3 are occupied, preserve that gap in your notes so the layout remains faithful to the saved grid.'
      },
      {
        title: 'Highlander is a scoped validation rule',
        content: 'Mikhagbf’s Highlander evaluation applies to the combined Basic + Extra weapon slots. It excludes Mainhand from duplicate checking. In practice, a duplicate name in Mainhand does not fail this application rule, while duplicate weapon names across Basic and Extra can. Treat the result as a grid consistency signal, not as a complete optimization verdict.'
      },
      {
        title: 'Keep keys and copies attached to the slot',
        content: 'When a grid uses a specific weapon copy, record its copy reference and the copy’s current state separately from the registry name. For keyed weapons, note key_skill_2 and key_skill_3 when the app has them; also record augmentation text when it identifies a Pendulum, Gauph Key, or Transcendence Key. This avoids a common failure mode where a grid looks correct by name but cannot be rebuilt from the account inventory.'
      },
      {
        title: 'Use a grid note as a test plan',
        content: 'Alongside the layout, record the purpose of the grid, the summon assumptions, what it is expected to survive, and the first failure condition you observed. The planner can track empty slots and readiness signals, but it does not infer every in-game mechanic. A clear note separates saved structure from conclusions you still need to test.'
      }
    ],
    faq: [
      { question: 'Does Highlander include Mainhand?', answer: 'No. The application’s duplicate scope is Basic + Extra; Mainhand is excluded.' },
      { question: 'Why preserve slotIndex instead of renumbering notes?', answer: 'Sparse slots are meaningful. Preserving slotIndex keeps a note aligned with the stored grid when an intermediate position is intentionally empty.' },
      { question: 'Can I use a registry name without an exact copy?', answer: 'Yes, for an early plan. Record the exact copy reference once the grid is tied to owned inventory so later changes remain auditable.' }
    ]
  },

  'team-planner': {
    slug: 'team-planner',
    title: 'GBF Team Planner | Linked Grids, MC Skills & Character Roles',
    hubCategory: 'core',
    hubBadge: 'Squad Setup',
    hubTitle: 'Team Planner & Front/Backline Roles',
    hubDescription: 'Build a tactical team record around a linked grid, MC class, skills, frontline/backline positions, essential slots, and practical notes.',
    h1: 'GBF Team Planner',
    intro: 'A team record is the bridge between a weapon grid and an actual test. Mikhagbf stores the linked grid, MC setup, explicit character positions, and user-authored role context so a team can be reviewed as a complete plan rather than a list of names.',
    sections: [
      {
        title: 'Anchor the team to a grid',
        content: 'Start with the team element and the grid it is meant to use. A linked grid makes the dependency visible: if the grid changes, the team should be retested rather than assumed equivalent. Keep the team’s purpose in its name or notes, such as a stable Full Auto attempt, a farm test, or a progression checkpoint.'
      },
      {
        title: 'Record the MC setup as executable context',
        content: 'Save the MC class, the selected skills, and any mainhand or sequencing notes that affect the test. The application’s export contract represents this as an mc object with class, skills, notes, and mainhand_note. Write skills as the values you actually selected; do not turn a planning note into a claim that a class always performs a particular role.'
      },
      {
        title: 'Use positions and roles to explain the party',
        content: 'Each team character has an explicit slot position such as frontline, backline, or sub, plus an optional slot role and an essential flag. Use role language as a practical explanation—mitigation, sustain, debuff coverage, damage flex, or backline support—while making clear that these are planning labels rather than an official game taxonomy.'
      },
      {
        title: 'Write failure conditions before the test',
        content: 'A useful team note says what success means and what to inspect when it fails: a missing debuff, a late trigger, a depleted sustain loop, a slow clear, or a character who cannot perform the intended job. Alternatives belong beside the original slot so a substitution is deliberate instead of a silent change to the record.'
      }
    ],
    faq: [
      { question: 'What does “essential” mean here?', answer: 'It is a user-defined team planning flag. It helps identify slots that should not be removed during a test; it is not an official viability judgment.' },
      { question: 'Can a team exist without a linked grid?', answer: 'The team model can represent an incomplete plan, but linking the intended grid makes review and export more useful.' },
      { question: 'Should role names be treated as game rules?', answer: 'No. Roles are explanatory labels for your plan and should be validated against the actual test.' }
    ]
  },

  'ai-roster-analysis-export': {
    slug: 'ai-roster-analysis-export',
    title: 'GBF Roster JSON Export | Schema 2.2.0 for External AI Analysis',
    hubCategory: 'workflow',
    hubBadge: 'AI Integration',
    hubTitle: 'Structured Export for External AI Analysis',
    hubDescription: 'Understand the versioned JSON roster export, prompt portability, inclusion controls, and privacy boundary before using an external AI tool.',
    h1: 'AI Roster Analysis Export',
    intro: 'Mikhagbf can produce a structured JSON snapshot for tactical analysis outside the application. This page explains what the export contains, how to keep prompts portable, and where the privacy boundary sits. The application does not automatically send account data to an AI service.',
    sections: [
      {
        title: 'Treat schema version as a contract',
        content: 'The current full roster export identifies itself as schema_version 2.2.0. Its meta block includes generated_at, export_type, format, and notes, while summary.payload_stats describes counts, estimated JSON size, format, and prompt optimization. Keep the version beside any saved analysis so a future schema change is visible instead of silently misread.'
      },
      {
        title: 'Know the useful planning sections',
        content: 'A full export can include profile context, Unite & Fight tier, Eternals, Evokers, Sandbox zones, Proud quests, readiness_summary, characters, weapons, summons, grids, teams, and recurring_tasks. Grids retain mainhand/basic/extra or summon slot groups, slot indexes, copy references, keys, and Highlander state. Teams retain linked_grid_id, MC context, positions, essential flags, and slot roles.'
      },
      {
        title: 'Use selectors and formats deliberately',
        content: 'The export supports scoped inclusion, element packages, optional character details, nested or compact format, and recurring task modes such as full, summary, pending, or none. Nested output is easier to read because it keeps inline registry objects. Compact output can reduce repetition by using weapon_id and summon_id references, with inline fallback when a reference cannot be resolved.'
      },
      {
        title: 'Keep the external AI boundary explicit',
        content: 'Generating or copying JSON is a user action. Mikhagbf does not automatically transmit your account data to OpenAI, Google, or another AI provider. Once you paste or upload the export elsewhere, that provider’s handling rules apply. Before sharing, choose the smallest scope that answers the question, remove anything unnecessary, and remember that notes and progression values can still be sensitive even without an email address.'
      },
      {
        title: 'A safe shape to explain in a prompt',
        content: '{\n  "meta": { "schema_version": "2.2.0", "format": "nested" },\n  "summary": { "payload_stats": { "format": "nested" } },\n  "characters": [],\n  "grids": {},\n  "teams": {}\n}\n\nThis is a shape illustration only. It contains no account data and should not be mistaken for a complete export.'
      }
    ],
    faq: [
      { question: 'Does exporting send my roster to an AI automatically?', answer: 'No. The application creates or displays the export. You decide whether to copy it to another service.' },
      { question: 'Why keep schema_version in a saved analysis?', answer: 'Field meaning can change. The version lets you identify which export contract the analysis used.' },
      { question: 'Is a public share link the same as a private export?', answer: 'No. Sharing is a separate opt-in public snapshot surface. Treat both as data disclosures and choose the narrowest surface you need.' }
    ]
  },

  'daily-weekly-checklist': {
    slug: 'daily-weekly-checklist',
    title: 'GBF Recurring Task Checklist | Daily, Weekly & Monthly Planning',
    hubCategory: 'workflow',
    hubBadge: 'Routine',
    hubTitle: 'Daily, Weekly & Monthly Checklist Manual',
    hubDescription: 'Structure recurring account work with period-aware completion, custom tasks, priorities, and reset-safe notes.',
    h1: 'GBF Daily, Weekly & Monthly Checklist',
    intro: 'A recurring checklist is most useful when it records what was completed for a specific period, not just a permanent list of reminders. Mikhagbf separates daily, weekly, and monthly period keys, keeps task status scoped to the account, and allows customization without requiring volatile event claims on this public page.',
    sections: [
      {
        title: 'Make frequency part of the task',
        content: 'Use daily tasks for work that should be reconsidered each day, weekly tasks for a weekly cap or review, and monthly tasks for a longer shop or milestone cycle. The application derives period keys for each frequency, so a completed daily task does not accidentally remain complete when the next period begins.'
      },
      {
        title: 'Prioritize by account goal',
        content: 'The seeded task catalog includes general, event, raid, high-rank, shop-trade, and other categories with priorities and optional minimum ranks. Those labels help organize a queue; they do not mean every account should complete every task. Disable or customize a task when it does not match the current account plan, and use custom notes to record the reason.'
      },
      {
        title: 'Use reset-aware review instead of fake freshness',
        content: 'This resource deliberately avoids publishing a live event schedule or claiming that a particular rotation is active. At the start of a new period, review pending work, check the current in-game requirements yourself, then update the task status. A reset-aware process remains useful even when event names and rewards change.'
      },
      {
        title: 'Keep the checklist connected to progression',
        content: 'A task should have a reason: a raid host may support a grid upgrade, Sandbox work may support Evoker or New World Foundation progress, and a weekly review may prevent a cap from being missed. Link the task note to the milestone it supports, while keeping the task itself short enough to scan and complete.'
      }
    ],
    faq: [
      { question: 'Does this page list the current event rotation?', answer: 'No. It explains the recurring-task workflow and avoids claims that become stale without a maintained live source.' },
      { question: 'What happens when a new period starts?', answer: 'The application uses a new period key for the task frequency, so status is evaluated for that period instead of copied as permanently complete.' },
      { question: 'Can I add my own task?', answer: 'The private recurring-task surface supports customizations and account-scoped status. Keep account-specific task names and notes private.' }
    ]
  },

  'unite-and-fight-planner': {
    slug: 'unite-and-fight-planner',
    title: 'GBF Unite and Fight Planner | Readiness, Testing & NM Preparation',
    hubCategory: 'workflow',
    hubBadge: 'Events',
    hubTitle: 'Unite & Fight Prep Planner',
    hubDescription: 'Prepare event work with separate character, grid, team, resource, and test checkpoints instead of one fragile setup claim.',
    h1: 'GBF Unite and Fight Prep Planner',
    intro: 'Unite & Fight preparation is a coordination problem: a character plan depends on a grid, the grid depends on copies and keys, and a Full Auto test depends on the team staying stable through its target. This framework organizes those dependencies without promising a date-specific clear or copying a live event guide.',
    sections: [
      {
        title: 'Start with the event objective',
        content: 'Write the target as a testable objective: farm a lower difficulty consistently, prepare a specific Nightmare progression step, or reduce manual intervention. Record the expected fight length and the reason the setup matters. This makes “ready” mean something more precise than having a complete-looking grid.'
      },
      {
        title: 'Check character readiness',
        content: 'Confirm ownership of the exact character variants, then review level, awakening, EMP or accessory notes, and the role you expect them to perform. Mark essential slots in the team plan only when removing that slot would invalidate the test. Keep a substitution beside the original rather than silently replacing it.'
      },
      {
        title: 'Check grid and team readiness together',
        content: 'Verify mainhand, basic, and extra slots, sparse slot indexes, exact copy references, key skills, summon assumptions, and the Highlander state where enabled. Then link the grid to a team with its MC class, skills, frontline/backline positions, and failure conditions. A grid can be structurally complete while the linked team remains untested.'
      },
      {
        title: 'Test progression, then record the failure',
        content: 'Test the safer target first and move upward only when the earlier setup is repeatable. Record the trigger that caused failure—survival, debuff coverage, sustain, clear time, or resource pressure—and change one variable at a time. Consumable and resource assumptions belong in private notes because they depend on your account and the event’s actual rules.'
      }
    ],
    faq: [
      { question: 'Does this planner provide a current NM200 setup?', answer: 'No. It provides a readiness framework. Published Setup Guides can provide concrete public examples when they are curated and current.' },
      { question: 'What should be tested first?', answer: 'Test the safest useful target that validates the linked grid and team. A repeatable baseline makes later NM progression changes easier to diagnose.' },
      { question: 'Should event dates be stored in this guide?', answer: 'Only when maintained from a trustworthy source. This evergreen page intentionally avoids volatile dates and rotations.' }
    ]
  },

  'account-progression-tracker': {
    slug: 'account-progression-tracker',
    title: 'GBF Account Progression Tracker | Eternals, Evokers & Milestones',
    hubCategory: 'workflow',
    hubBadge: 'Progression',
    hubTitle: 'Account Progression Tracker',
    hubDescription: 'Turn long-term account goals into reviewable milestones across profile context, Eternals, Evokers, Sandbox, Proud quests, and owned-copy state.',
    h1: 'GBF Account Progression Tracker',
    intro: 'Long-term progression is easier to manage as a set of evidence-backed milestones than as one “account strength” number. Mikhagbf combines account profile context, progression trackers, owned-copy state, grids, teams, and readiness checks so the next action can be explained.',
    sections: [
      {
        title: 'Use milestones with evidence',
        content: 'A useful milestone has a state and a next action: an Eternal obtained or awaiting a stage, an Evoker uncap step, a Sandbox zone with remaining work, a Proud quest clear, or a weapon copy that still needs a skill or awakening decision. The private progression tables store these states per account rather than inferring them from public registry rows.'
      },
      {
        title: 'Keep profile context separate from completion',
        content: 'Rank, master level, default MC class, hard-mode state, and profile notes provide context for prioritization. They do not prove that a grid or team is ready. Use them alongside the actual owned-copy, grid, team, and progression rows, and avoid reducing the account to a single score that hides the reason a milestone is blocked.'
      },
      {
        title: 'Review progression in dependency order',
        content: 'When choosing the next milestone, inspect the dependency first: missing ownership, an incomplete weapon copy, an untested grid, a missing team link, or a task/resource bottleneck. The readiness surface and structured export expose several of these checks. Use their output to choose a fix, then update the underlying private state when the fix is complete.'
      },
      {
        title: 'Keep a durable audit trail',
        content: 'Notes should answer why a milestone is deferred, what was tested, and what would change the decision. This is especially useful for progression rows that remain relevant across multiple events. Public pages can teach the system; your actual milestone values, notes, and account profile stay behind the private Token + PIN boundary.'
      }
    ],
    faq: [
      { question: 'Is this an exhaustive GBF progression encyclopedia?', answer: 'No. It is a planning system for the progression trackers the application actually stores.' },
      { question: 'Can readiness prove that an account is finished?', answer: 'No. Readiness summarizes modeled gaps. It cannot represent every in-game condition or guarantee a clear.' },
      { question: 'Which data is private?', answer: 'Profile values, progression states, owned copies, grids, teams, notes, and exports are account data and are not used to generate public library pages.' }
    ]
  },

  'grid-notes-template': {
    slug: 'grid-notes-template',
    title: 'GBF Grid Notes Template | Mainhand, Slots, Summons & Failure Conditions',
    hubCategory: 'template',
    hubBadge: 'Grid Form',
    hubTitle: 'Grid Notes Template',
    hubDescription: 'Copy a practical Markdown blueprint for documenting a grid’s purpose, slot indexes, keys, summon assumptions, strengths, and next upgrades.',
    h1: 'GBF Grid Notes Template',
    intro: 'Use this copyable template when a grid needs more explanation than a screenshot. It follows Mikhagbf’s mainhand/basic/extra model, leaves room for sparse slot indexes, and keeps the test result beside the structure that produced it.',
    sections: [
      {
        title: 'How to fill the template',
        content: 'Write one element and one purpose per note. Keep Mainhand separate from Basic and Extra. Preserve slotIndex values even when a slot is empty, identify exact weapon copies when the grid is account-bound, and record key skills in the slot that uses them. For Highlander, state that the application rule checks Basic + Extra and excludes Mainhand.'
      },
      {
        title: 'Separate structure from conclusions',
        content: 'The weapon and summon sections describe what was saved or tested. Strengths, failure conditions, and next upgrades describe what you observed. That distinction makes the note useful after the account changes and prevents an unverified assumption from looking like registry data.'
      },
      {
        title: 'Copy, then adapt privately',
        content: 'The button below copies Markdown only; it does not read your roster or send anything to a service. Replace the placeholders with your own plan after copying, and keep account-specific names, copy IDs, and notes in the private workspace or another private document.'
      }
    ],
    faq: [
      { question: 'Why does the template include both slotIndex and a label?', answer: 'The label helps a person read the note; slotIndex preserves the application’s sparse slot identity.' },
      { question: 'Should copy IDs be published?', answer: 'No. Copy IDs are account-specific. Use placeholders in a public example and keep real IDs private.' },
      { question: 'Does this template calculate damage?', answer: 'No. It documents a testable grid plan and its observed failure conditions.' }
    ],
    template: {
      markdown: '# Grid Plan\n\nElement: [Fire / Water / Earth / Wind / Light / Dark]\nPurpose: [farm / Full Auto / progression / test]\nTarget or fight context: [private note]\n\n## Weapon layout\n\nMainhand: [weapon name]\nMainhand copy or key notes: [optional private reference]\n\n### Basic slots\n\n- slotIndex 0: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n- slotIndex 1: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n- slotIndex 2: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n- slotIndex 3: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n- slotIndex 4: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n- slotIndex 5: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n- slotIndex 6: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n- slotIndex 7: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n- slotIndex 8: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n\n### Extra slots\n\n- slotIndex 0: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n- slotIndex 1: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n- slotIndex 2: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n- slotIndex 3: [weapon] | copy: [private reference] | stars: [ ] | keys/augmentation: [ ]\n\nHighlander enabled: [yes / no]\nHighlander note: [Mikhagbf checks Basic + Extra; Mainhand is excluded.]\n\n## Summons\n\nMain summon: [summon / aura assumption]\nFriend summon: [summon / aura assumption]\nSub summons: [list]\nSub-aura notes: [optional]\n\n## Review\n\nStrengths: [what the setup does reliably]\nFailure conditions: [what failed or remains untested]\nNext upgrades: [one to three concrete next actions]\nLast tested: [YYYY-MM-DD or leave blank]\n',
      fields: [
        { name: 'Purpose', explanation: 'State the job of the grid so “complete” has a concrete meaning.' },
        { name: 'Mainhand / Basic / Extra', explanation: 'Keep the three regions separate and preserve slotIndex for sparse layouts.' },
        { name: 'Keys and copy reference', explanation: 'Record key skills, augmentation, and exact copy context when the plan depends on them.' },
        { name: 'Strengths and failure conditions', explanation: 'Describe observed behavior instead of implying an unverified optimization result.' },
        { name: 'Next upgrades', explanation: 'Choose a small ordered list so the note leads to an action.' }
      ]
    }
  },

  'team-notes-template': {
    slug: 'team-notes-template',
    title: 'GBF Team Notes Template | MC Setup, Frontline Roles & Alternatives',
    hubCategory: 'template',
    hubBadge: 'Team Form',
    hubTitle: 'Team Notes Template',
    hubDescription: 'Copy a practical Markdown blueprint for purpose, MC class and skills, linked grid, character positions, interactions, and failure conditions.',
    h1: 'GBF Team Notes Template',
    intro: 'Use this template to document the team that a grid is meant to support. It keeps MC context, character positions, role labels, essential slots, alternatives, and observed failure conditions together so a test can be repeated instead of reconstructed from memory.',
    sections: [
      {
        title: 'Describe the team’s purpose first',
        content: 'Name the target and the desired behavior before listing characters. A purpose such as “stable long Full Auto test” gives the role and failure fields meaning. Link the intended grid by its private name or ID, but use a placeholder if the note will be shared publicly.'
      },
      {
        title: 'Use the application’s team vocabulary',
        content: 'Record MC class, selected skills, and mainhand context. For characters, distinguish frontline, backline, and sub positions. Mark an essential slot only when the test depends on it, then use role labels such as mitigation, sustain, debuff, damage flex, or passive support as explanations—not as official classifications.'
      },
      {
        title: 'Make alternatives and failure conditions actionable',
        content: 'For each alternative, write what it preserves and what it changes. For failures, record the observed trigger and the next variable to test. This prevents a team note from becoming a static roster list and makes it useful when a linked grid or target changes.'
      }
    ],
    faq: [
      { question: 'Should I publish my real team note?', answer: 'Only share deliberately curated public content. Account-specific character ownership, grid IDs, and private notes belong in the private workspace.' },
      { question: 'Are frontline and backline roles official categories?', answer: 'They are practical planning labels used by the application model. The note should explain the actual job rather than relying on the label alone.' },
      { question: 'What makes a team note complete?', answer: 'A purpose, linked grid context, MC setup, explicit positions, role or essential context, alternatives, and a recorded test result or next test.' }
    ],
    template: {
      markdown: '# Team Plan\n\nPurpose: [fight / farm / Full Auto / progression]\nTarget or fight context: [private note]\nElement: [Fire / Water / Earth / Wind / Light / Dark]\nLinked grid: [grid name or private ID]\n\n## Main Character\n\nClass: [MC class]\nSkills: [skill 1], [skill 2], [skill 3]\nMainhand: [mainhand context]\nMC notes: [sequence, timing, or constraints]\n\n## Party\n\n### Frontline\n\n1. [Character / variant]\n   - role: [mitigation / sustain / debuff / damage / flex]\n   - essential: [yes / no]\n   - key interactions: [what this slot contributes]\n   - alternative: [replacement and what changes]\n\n2. [Character / variant]\n   - role: [ ]\n   - essential: [yes / no]\n   - key interactions: [ ]\n   - alternative: [ ]\n\n3. [Character / variant]\n   - role: [ ]\n   - essential: [yes / no]\n   - key interactions: [ ]\n   - alternative: [ ]\n\n### Backline / Sub\n\n- [Character / variant] | role: [passive support or insurance] | essential: [yes / no]\n- [Character / variant] | role: [ ] | essential: [yes / no]\n\n## Test review\n\nExpected behavior: [what should happen]\nObserved strengths: [what worked]\nFailure conditions: [what failed or remains untested]\nAlternatives to test: [ordered list]\nNext test: [one concrete change]\nLast tested: [YYYY-MM-DD or leave blank]\n',
      fields: [
        { name: 'Purpose and linked grid', explanation: 'Explain what the team is for and which grid assumptions it depends on.' },
        { name: 'MC class and skills', explanation: 'Record the selected setup, not a generic class recommendation.' },
        { name: 'Positions, roles, and essential flags', explanation: 'Make the party structure explicit while treating role labels as user planning context.' },
        { name: 'Alternatives', explanation: 'Describe the tradeoff of a replacement instead of listing an untested name.' },
        { name: 'Failure conditions and next test', explanation: 'Turn the note into a repeatable experiment.' }
      ]
    }
  }
};

export function getGbfPage(slug: string) {
  return Object.hasOwn(gbfPages, slug) ? gbfPages[slug] : null;
}

export function resolveGbfPages(slugs: readonly string[]) {
  const pages = [...new Set(slugs)].map((slug) => getGbfPage(slug));
  return pages.filter((page): page is GbfPage => page !== null);
}
