export interface GBFContentSection {
	title: string;
	content: string;
}

export interface GBFFAQItem {
	question: string;
	answer: string;
}

export type GBFHubCategory = 'core' | 'workflow' | 'template';

export interface GBFPage {
	slug: string;
	title: string;
	metaDescription: string;
	hubCategory: GBFHubCategory;
	hubBadge: string;
	hubTitle: string;
	hubDescription: string;
	h1: string;
	intro: string;
	sections: GBFContentSection[];
	faq: GBFFAQItem[];
}

export const gbfPages: Record<string, GBFPage> = {
	'roster-planner': {
		slug: 'roster-planner',
		title: 'Private GBF Roster Planner & Progression Tracker',
		metaDescription: 'Organize and track your Granblue Fantasy characters, weapons, and summons in a secure, privacy-first workspace. Optimize progression without public tracking.',
		hubCategory: 'core',
		hubBadge: 'Roster Setup',
		hubTitle: 'Private Roster Planner & Tracker',
		hubDescription: 'Track owned characters, uncap levels, and variants. Learn the benefits of structured database isolation over traditional spreadsheet management.',
		h1: 'Private Granblue Fantasy Roster Planning',
		intro: 'Managing a mature Granblue Fantasy account requires tracking hundreds of characters, uncap levels, and weapon configurations. While many players rely on public lists or shared spreadsheets, keeping your roster organized in a private, structured database reduces account-management friction and secures your progress.',
		sections: [
			{
				title: 'The Friction of Traditional Roster Tracking',
				content: 'Tracking character variants (Grand, Summer, Holiday, etc.) and uncap stages in text documents or complex spreadsheets often leads to formatting errors and manual cross-referencing lag. As your roster grows, keeping an accurate record of who you own and what notes you have for specific fights becomes a chore in itself.'
			},
			{
				title: 'Privacy-First Database Isolation',
				content: 'A roster tracker should not trade your personal details or account information for convenience. By using an isolated database structure with secure login credentials (such as Token + PIN auth) and zero personal identifiers, you can plan grids and team layouts in complete privacy, without any third-party tracking.'
			},
			{
				title: 'Connecting Roster State to Planning Tools',
				content: 'Roster tracking is most effective when it directly integrates with your workspace. Connecting your owned units, weapon copies (with their specific uncap stars and awakening choices), and summon quantities ensures that when you build grids or assign teams, the database can validate if your planned setup matches your actual account inventory.'
			},
			{
				title: 'Structured Roster Audits',
				content: 'Instead of guessing which element requires active farming or which characters are missing for a specific setup, a structured roster layout lets you review Element-by-Element coverage. By keeping registry data synchronized with wiki standards, you maintain an up-to-date catalog of weapons, characters, and summons.'
			}
		],
		faq: [
			{
				question: 'Does this roster planner sync automatically with my game account?',
				answer: 'No. To ensure absolute account safety, privacy, and compliance with game rules, this planner does not connect directly to Granblue Fantasy servers. Roster synchronization is performed via browser-side registry imports from public wiki references and user-managed copy counts.'
			},
			{
				question: 'How is my private roster data secured?',
				answer: 'Your account data is completely isolated. The database contains no emails, usernames, or password recovery mechanisms. Access is managed through a secure, randomized 20-digit token and PIN verification system, meaning only you have the keys to view or edit your roster.'
			},
			{
				question: 'Can I track roster notes and upgrades manually?',
				answer: 'Yes. You can manage character ownership status and attach personal notes to any unit or weapon copy. This helps you document which characters are reserved for specific strategies or identify pending upgrades.'
			}
		]
	},
	'weapon-grid-planner': {
		slug: 'weapon-grid-planner',
		title: 'GBF Weapon Grid Planner | Highlander Check & Key Optimizer',
		metaDescription: 'Plan your Granblue Fantasy weapon grids with structured mainhand, basic, and extra slots. Apply automated Highlander duplicate checks and key optimization.',
		hubCategory: 'core',
		hubBadge: 'Grid Setup',
		hubTitle: 'Weapon Grid Planner & Highlander Logic',
		hubDescription: 'Plan weapon grids across mainhand, basic, and extra slots. Understand automated Highlander checks and key optimizations.',
		h1: 'Granblue Fantasy Weapon Grid Planner',
		intro: 'A well-optimized weapon grid is the core of any successful team in Granblue Fantasy. Planning your grid layouts—separating mainhands, basic slots, and extra slots—allows you to visualize your damage grid, verify skill combinations, and run automated audits before committing resources in-game.',
		sections: [
			{
				title: 'Visualizing Grid Structure',
				content: 'Modern GBF weapon grids are structured into distinct areas: the Mainhand slot (which determines your Main Character\'s ougi effects), up to 9 basic slots, and additional extra slots (used in specific zones like Replicard Sandbox, Revans raids, or other advanced content). Keeping these slots organized helps you spot gaps in your element coverage.'
			},
			{
				title: 'Automated Highlander Duplicate Checks',
				content: 'Highlander grids (using weapons like Scales of Anubis or Caim\'s passive) require every weapon in the active grid to be unique. In GBF, the Mainhand slot is evaluated differently depending on the class, while basic and extra grid slots must have no duplicate weapons. Having an automated validation system checks basic and extra slots to prevent double-equipping errors.'
			},
			{
				title: 'Optimizing Weapon Keys and Augmentations',
				content: 'Advanced weapons like Dark Opus, Draconic, or Ultima weapons support multiple key slots that alter grid stats (such as Stamina, Skill Cap, or Trium). Tracking which keys are assigned to each weapon in your plan prevents configuration errors and ensures your damage calculations remain aligned with your strategy.'
			},
			{
				title: 'Element and Category Management',
				content: 'Different raids require different grid variations. A planning workspace lets you save multiple grids per element and categorize them by role (such as Full Auto, Manual, Burst, or One-Turn Kill). This keeps your setups organized and allows for quick comparison when switching between raid timelines.'
			}
		],
		faq: [
			{
				question: 'Does this weapon grid planner recommend the "best grid"?',
				answer: 'No. The grid planner is a structured planning canvas, not a recommendation guide or meta-tier engine. It helps you organize, document, and validate your own grid configurations and keys based on your actual weapon copies.'
			},
			{
				question: 'Why does the Highlander check exclude the Mainhand slot?',
				answer: 'In Granblue Fantasy, Highlander conditions evaluate weapon names across the basic and extra grid slots, while the mainhand is excluded from this duplicate count in specific tactical scenarios. The checker replicates this logic to ensure accurate planning.'
			},
			{
				question: 'Can I plan grids for Replicard Sandbox extra slots?',
				answer: 'Yes. The grid builder supports basic weapon slots (0-8) and extra weapon slots (0-2), allowing you to construct and validate full 13-weapon grids for content that supports extra slots.'
			}
		]
	},
	'team-planner': {
		slug: 'team-planner',
		title: 'GBF Team Planner | MC Class, Skills & Front/Backline Roles',
		metaDescription: 'Link Granblue Fantasy team compositions to weapon grids, main character classes, skills, and front/backline roles in a structured planner.',
		hubCategory: 'core',
		hubBadge: 'Squad Setup',
		hubTitle: 'Team Planner & Front/Backline Roles',
		hubDescription: 'Link element-specific grids, main character classes, sub-skills, and customize roles for tactical frontline/backline coordination.',
		h1: 'Granblue Fantasy Team Planner',
		intro: 'Building a team in Granblue Fantasy involves aligning character passives, weapon skills, and main character abilities. By linking your character compositions directly to elements, grids, and main character (MC) roles, you can build a complete, cohesive tactical blueprint.',
		sections: [
			{
				title: 'Linking Teams to Weapon Grids',
				content: 'A team setup is only as strong as the weapon grid supporting it. A structured team planner ensures that every team you configure is linked to a matching-element grid. This maintains system coherence and ensures that your characters benefit from the appropriate grid skills.'
			},
			{
				title: 'Main Character Class and Skills Setup',
				content: 'The Main Character is the anchor of your team. Tracking the MC\'s class (such as Kengo, Relic Buster, or Yamato), class-specific skills (like Mist, Tactical Shield, or Limit Burst), and mainhand note ensures that you have a clear plan for your MC\'s turn rotations and role.'
			},
			{
				title: 'Frontline, Backline, and Strategic Roles',
				content: 'Granblue Fantasy team slots are divided into active frontline positions (slots 0-3) and backline sub-members (slots 4-5). Beyond layout order, labeling character roles (such as Standard, Sacrifice for bringing in Evokers, or Swap Target) helps document exactly how your party is expected to transition during a raid.'
			},
			{
				title: 'Auditing Setup Completeness',
				content: 'A team planner should alert you to gaps before you enter a raid. By running validation checks, you can quickly identify if a team slot is empty, if the grid element is mismatched, or if essential character skills are unassigned, ensuring your setups are ready for deployment.'
			}
		],
		faq: [
			{
				question: 'Does the team planner recommend specific team builds?',
				answer: 'No. The team planner is a document-and-audit workspace. It does not recommend which characters to use or tell you the "best team." It provides the structure for you to plan and document your own team layouts.'
			},
			{
				question: 'What does the "essential" flag mean for a character slot?',
				answer: 'The essential flag is a personal planning label. Marking a character as essential indicates that the team setup cannot function without their specific kit (e.g., core buffers or defense enablers), helping you track team dependencies.'
			},
			{
				question: 'Can I document MC sub-skills and rotation notes?',
				answer: 'Yes. The team builder includes fields for MC class, a list of active skills, and custom note sections for both general team strategy and mainhand-specific behaviors.'
			}
		]
	},
	'ai-roster-analysis-export': {
		slug: 'ai-roster-analysis-export',
		title: 'Structured GBF Roster Export | Portable JSON for AI Analysis',
		metaDescription: 'Export your Granblue Fantasy roster, grid, and team state as portable JSON for tailored progression analysis in external AI tools.',
		hubCategory: 'workflow',
		hubBadge: 'AI Integration',
		hubTitle: 'Structured Export for External AI Analysis',
		hubDescription: 'Build schema-conforming JSON exports for external AI models. Explicitly designed as a database exporter, not an in-app chatbot.',
		h1: 'Structured GBF Export for External AI',
		intro: 'Analyzing a complex Granblue Fantasy roster can be challenging. While the app does not contain an in-app chatbot, it provides powerful structured export tools. By converting your private account state into clean, schema-conforming JSON, you can use external AI tools to receive tailored advice.',
		sections: [
			{
				title: 'Why Structured Data Matters for AI',
				content: 'Large language models (LLMs) can struggle to interpret raw screenshots of game screens or unformatted text lists. By exporting your roster, grids, and team states in a structured, validated JSON format, you enable external AI tools to accurately scan your units, weapons, and progression levels without reading errors.'
			},
			{
				title: 'Granular Export Scopes',
				content: 'Depending on the question you want to ask, a full account export might contain more data than needed. The export system supports multiple scopes (such as full roster, owned characters only, element-specific blocks, or individual team packages) to help you stay within prompt context windows.'
			},
			{
				title: 'Our Stance on In-App Chatbots',
				content: 'We believe in lightweight, fast, and privacy-focused applications. Instead of bundling a heavy chatbot interface or sharing your data with external servers automatically, we provide the structured data tools. This allows you to choose your preferred external AI platform (like Gemini or GPT) and keep control of your data.'
			},
			{
				title: 'How to Prompt an External AI with Your Export',
				content: 'Once you copy or download your roster JSON, you can paste it into an AI tool alongside specific instructions. For example, you can ask: "Given this Fire team and weapon grid JSON, what weapon keys or slot changes should I prioritize to clear Unite & Fight Proud difficulty?"'
			}
		],
		faq: [
			{
				question: 'Is there a chatbot inside the roster manager app?',
				answer: 'No. There is no in-app AI chat interface. We focus on providing a secure, structured database of your account state, allowing you to copy or download that state to analyze it in your own external AI sessions.'
			},
			{
				question: 'Does the JSON export contain any private account credentials?',
				answer: 'No. The export file strictly contains game-domain data (owned characters, weapon copies, active grids, teams, and progression counts). It never includes your login token, PIN, session cookies, or server configuration details.'
			},
			{
				question: 'How do I download or copy the AI-ready export?',
				answer: 'You can go to the Export page inside your account dashboard, select your desired export scope (such as Full or Element-specific), and click to copy the JSON text or download it as a file.'
			}
		]
	},
	'daily-weekly-checklist': {
		slug: 'daily-weekly-checklist',
		title: 'GBF Daily & Weekly Checklist | Recurring Task Organizer',
		metaDescription: 'Plan and organize your recurring daily, weekly, and monthly Granblue Fantasy tasks. Standardize your host routine and chore lists for long-term progression.',
		hubCategory: 'workflow',
		hubBadge: 'Routine',
		hubTitle: 'Daily & Weekly Checklist Manual',
		hubDescription: 'Organize and track your daily host routines, weekly skips, and monthly shop resets without memory lag or scattered notes.',
		h1: 'Granblue Fantasy Daily & Weekly Task Checklist',
		intro: 'Granblue Fantasy features numerous daily hosts, weekly raids, and monthly resets that drive weapon uncaps and material gathering. Keeping these tasks organized in a structured checklist prevents progression loss and helps optimize your gaming schedule.',
		sections: [
			{
				title: 'The Challenge of Recurring Tasks',
				content: 'With dozen of daily raid limits, weekly pendant caps, and monthly shop resets, it is easy to lose track of what has been hosted or skipped. Forgetting recurring runs slows down weapon uncaps and limits your stockpile of critical progression materials.'
			},
			{
				title: 'Structuring Your Daily Routine',
				content: 'An effective daily schedule groups tasks by priority. For example, players often separate high-priority hosts (like daily Omega Skirmishes or specific uncap materials) from optional secondary hosts. Standardizing this list allows you to run through daily clears efficiently.'
			},
			{
				title: 'Weekly Skips and Monthly Shop Resets',
				content: 'Beyond daily tasks, weekly targets include capping Renown/Prestige pendants or executing raid skips to save time. Monthly resets typically focus on shop exchanges (such as buying half-elixirs or steel bricks). Incorporating these tasks into a broader planner ensures no reset passes uncompleted.'
			},
			{
				title: 'Rank-Based Customizations',
				content: 'A generic checklist becomes cluttered as your account progresses. Lower-rank raids become trivial or obsolete once you reach late-game targets. A planning structure should allow you to disable templates you no longer need and highlight high-priority raids matching your rank.'
			}
		],
		faq: [
			{
				question: 'Does this checklist update automatically when I complete tasks in-game?',
				answer: 'No. To ensure absolute account privacy, this checklist does not hook into game servers. Completed tasks are tracked manually or via the private user dashboard.'
			},
			{
				question: 'What are the most important daily tasks for new players?',
				answer: 'Typically, hosting daily Omega (Magna) raids for weapons and clearing hard skirmishes for gold and materials. The checklist helps you focus on what fits your rank.'
			},
			{
				question: 'Can I write custom tasks and prioritize them?',
				answer: 'Yes, you can plan custom chores (such as farming a specific weapon) and set priorities to suit your immediate goals.'
			}
		]
	},
	'unite-and-fight-planner': {
		slug: 'unite-and-fight-planner',
		title: 'GBF Unite and Fight Prep Planner | Event Readiness Checklist',
		metaDescription: 'Plan your weapon grids, character setups, and team configurations for the next Unite and Fight event. Organize your preparation workflow privately.',
		hubCategory: 'workflow',
		hubBadge: 'Events',
		hubTitle: 'Unite & Fight Prep Planner',
		hubDescription: 'Prepare weapon grids, character setups, and team compositions in advance of Guild War. Focus on preparation checklists.',
		h1: 'Granblue Fantasy Unite & Fight Preparation Planner',
		intro: 'Unite and Fight (Guild War) is a major team-based event in Granblue Fantasy. Preparing your account for the event—evaluating grids, documenting team setups, and running backup exports—ensures your setups are verified and ready for intense raid battles.',
		sections: [
			{
				title: 'Evergreen Preparation Workflow',
				content: 'Preparing for Unite and Fight follows a reliable routine: auditing character options for the target element, verifying weapon grids, and testing party compositions. Gathering this information early highlights upgrade gaps before the battles begin.'
			},
			{
				title: 'Documenting Grids and Keys',
				content: ' Guild War bosses demand different setups for Burst (one-turn kills) and high-difficulty Full Auto runs. Structuring grids for both scenarios allows you to document which Dark Opus or Ultima keys are required, ensuring quick switches between grids.'
			},
			{
				title: 'Team Synergies and Role Assignments',
				content: 'Assigning character positions requires planning active frontline roles and backline supports (like Evokers or passive stat buffers). Planning these configurations alongside Main Character sub-skills prevents assembly mistakes under time constraints.'
			},
			{
				title: 'Roster Data Backups for Event Safety',
				content: 'With major roster shifts occurring before and during the event, keeping a complete account backup is critical. Exporting your setups as portable JSON files guarantees that you preserve your strategy notes and can review them in external analysis tools.'
			}
		],
		faq: [
			{
				question: 'Does this planner tell me which element or boss is next?',
				answer: 'No. Because element rotations change, this guide is evergreen. It provides the layout structure to plan for any element you choose.'
			},
			{
				question: 'Does the app recommend the meta setups for Guild War?',
				answer: 'No, the app is a planning workspace. It does not make meta claims or recommend character combinations.'
			},
			{
				question: 'Can I export my event prep configurations?',
				answer: 'Yes. You can export your planned team and grid setups as structured JSON to review them in external AI systems or keep them as local text backups.'
			}
		]
	},
	'account-progression-tracker': {
		slug: 'account-progression-tracker',
		title: 'GBF Account Progression Tracker | Long-Term Account Audits',
		metaDescription: 'Track your long-term Granblue Fantasy progression: roster coverage, weapon copies, summon transcendence, active grids, and custom progression notes.',
		hubCategory: 'workflow',
		hubBadge: 'Progression',
		hubTitle: 'Account Progression Tracker',
		hubDescription: 'Track long-term progression milestones, uncap goals, Evoker domains, Eternal recruitments, and custom progression notes.',
		h1: 'Granblue Fantasy Account Progression Tracker',
		intro: 'Granblue Fantasy is a game of incremental progression spanning months or years. Tracking your long-term progress—owned units, uncap states, grids configured, and clearing records (Eternals/Evokers)—helps you visualize account value and plan your next farming targets.',
		sections: [
			{
				title: 'Visualizing Account Milestones',
				content: 'Tracking milestones (such as recruited Eternals, Evoker domains, and proud quest clears) maps your overall progress. Documenting these achievements provides a long-term progression timeline for your account.'
			},
			{
				title: 'Copy-State Inventory Audits',
				content: 'Because your storage holds numerous unmapped weapon copies and summons, separating canonical wiki records from your actual inventory count is essential. Auditing uncap stars and awakening levels tracks your actual power state.'
			},
			{
				title: 'Saved Grid and Team Evolution',
				content: 'As new weapons and characters release, your old setups shift. Keeping history notes on older grids and teams allows you to review how your builds have evolved, making it easier to revert to stable setups if needed.'
			},
			{
				title: 'Documenting Progression Goals',
				content: 'Progression is driven by setting specific targets, such as accumulating materials for an Eternal transcendence or farming a specific weapon drop. Adding personal strategy notes keeps your focus aligned with immediate progression goals.'
			}
		],
		faq: [
			{
				question: 'Does this tracker evaluate my account value in money or tier lists?',
				answer: 'No. It is an operational tracker for organization and planning, not a valuation tool.'
			},
			{
				question: 'How does the tracker handle custom progression notes?',
				answer: 'You can attach unique text notes to any weapon copy, summon, or general account profile to remember your upgrade plans.'
			},
			{
				question: 'Can I run automated readiness checks on my progress?',
				answer: 'Yes. You can audit grid readiness to quickly view which weapon slots or character slots are incomplete or mismatched in element.'
			}
		]
	},
	'grid-notes-template': {
		slug: 'grid-notes-template',
		title: 'GBF Grid Notes Template | Weapon & Summon Layout Blueprint',
		metaDescription: 'Use this practical manual planning template to document your weapon grids, mainhands, extra slots, summon configurations, and Highlander check lists.',
		hubCategory: 'template',
		hubBadge: 'Grid Form',
		hubTitle: 'Grid Notes Template',
		hubDescription: 'Copy and use a practical manual layout blueprint for documenting weapon lists, extra slots, sub-summons, and grid notes.',
		h1: 'GBF Weapon Grid & Summon Planning Template',
		intro: 'When designing a new weapon grid in Granblue Fantasy, documenting the purpose and layout of each slot is key. Below is a practical manual template you can use on paper, in text files, or in your private digital workspace to plan grids structurally.',
		sections: [
			{
				title: 'Manual Grid Blueprint Structure',
				content: 'Use this copyable template to document your grid configurations manually in a notepad or spreadsheet:\n\n```text\n--- GBF GRID BLUEPRINT ---\nGrid Name: [e.g. Wind Magna Burst]\nElement:   [Fire/Water/Earth/Wind/Light/Dark]\nCategory:  [FA/Manual/Burst/OTK]\n\n[WEAPONS]\n- Mainhand: [Weapon Name, Stars, Trans Level, Awakening, Keys]\n- Slot 1:   [Weapon Name, Stars, Trans Level, Keys]\n- Slot 2:   [Weapon Name, Stars, Trans Level, Keys]\n- Slot 3:   [Weapon Name, Stars, Trans Level, Keys]\n- Slot 4:   [Weapon Name, Stars, Trans Level, Keys]\n- Slot 5:   [Weapon Name, Stars, Trans Level, Keys]\n- Slot 6:   [Weapon Name, Stars, Trans Level, Keys]\n- Slot 7:   [Weapon Name, Stars, Trans Level, Keys]\n- Slot 8:   [Weapon Name, Stars, Trans Level, Keys]\n- Slot 9:   [Weapon Name, Stars, Trans Level, Keys]\n\n[EXTRA SLOTS] (Replicard/Revans)\n- Extra 1:  [Weapon Name, Stars, Trans Level]\n- Extra 2:  [Weapon Name, Stars, Trans Level]\n- Extra 3:  [Weapon Name, Stars, Trans Level]\n\n[SUMMONS]\n- Main:     [Summon Name, Stars, Trans Level]\n- Friend:   [Summon Name, Stars]\n- Sub 1:    [Summon Name, Stars, Trans Level]\n- Sub 2:    [Summon Name, Stars]\n- Sub 3:    [Summon Name, Stars]\n- Sub 4:    [Summon Name, Stars]\n- Sub Aura 1: [Summon Name, Stars]\n- Sub Aura 2: [Summon Name, Stars]\n\n[CHECKS]\n- Highlander Enabled: [Yes/No]\n- Grid Strategy Notes: [Describe raid targets, turn limits, etc.]\n---------------------------\n```'
			},
			{
				title: 'Mainhand and Basic Weapons Separation',
				content: 'A standard planning template keeps the Mainhand weapon distinct from the basic grid slots. The Mainhand governs the MC\'s ougi skills and class requirements, while the basic slots provide raw grid skills. Keeping them separate prevents equipping errors.'
			},
			{
				title: 'Documenting Extra Slots and Summons',
				content: 'Advanced battle zones unlock extra slots for your grid. Your template should include dedicated entries for extra weapons and categorize sub-summons separate from sub-auras (which do not provide stat modifiers but activate passive skills).'
			},
			{
				title: 'Highlander Validation Checklists',
				content: 'When planning a grid that relies on singleton weapon skills (Highlander), your planning checklist must audit slots 1-9 and extra slots to verify that no weapon name is repeated. The Mainhand slot is excluded from this validation step.'
			}
		],
		faq: [
			{
				question: 'How do I use this template manually?',
				answer: 'You can copy the raw markdown structure provided on this page and paste it into any text editor or spreadsheet to organize your ideas.'
			},
			{
				question: 'How does the app automate this template?',
				answer: 'Mikhagbf Roster Manager turns this text blueprint into an interactive grid builder, automatically checking for weapon duplicates and verifying slots.'
			},
			{
				question: 'Why is the Mainhand separated from basic slots in the template?',
				answer: 'The Mainhand weapon defines your Main Character\'s charge attack effects and class weapon profile, behaving differently from regular grid weapons.'
			}
		]
	},
	'team-notes-template': {
		slug: 'team-notes-template',
		title: 'GBF Team Notes Template | Character Roles & MC Setup Guide',
		metaDescription: 'Use this practical team notes planning template to organize your character positions, MC classes, sub-skills, essential units, and raid strategies.',
		hubCategory: 'template',
		hubBadge: 'Team Form',
		hubTitle: 'Team Notes Template',
		hubDescription: 'Copy and use a manual layout blueprint to document MC classes, front/backline positions, turn routines, and strategies.',
		h1: 'GBF Team Composition & Setup Blueprint Template',
		intro: 'Successful party layouts in Granblue Fantasy combine character skills and MC classes to handle raid triggers. This manual planning blueprint helps you document front/backline positioning, MC sub-skills, and key combat roles.',
		sections: [
			{
				title: 'Manual Team Blueprint Structure',
				content: 'Use this copyable template to document your party configurations manually in a notepad or spreadsheet:\n\n```text\n--- GBF TEAM BLUEPRINT ---\nTeam Name:   [e.g. Fire Mugen Full Auto]\nElement:     [Fire/Water/Earth/Wind/Light/Dark]\nLinked Grid: [Name of associated weapon grid]\nTeam Type:   [FA/Manual/Burst/OTK]\n\n[MAIN CHARACTER]\n- Class:      [e.g. Relic Buster]\n- Skill 1:    [e.g. Tactical Shield]\n- Skill 2:    [e.g. Limit Burst]\n- Skill 3:    [e.g. Armor Break]\n- MH Note:    [e.g. Mainhand weapon behavior notes]\n- MC Notes:   [e.g. Class mastery level or sub-class options]\n\n[CHARACTERS]\n- Slot 1 (Front): [Character Name, Role: Standard/Sacrifice/Swap, Essential: Yes/No]\n- Slot 2 (Front): [Character Name, Role, Essential]\n- Slot 3 (Front): [Character Name, Role, Essential]\n- Slot 4 (Front): [Character Name, Role, Essential]\n- Slot 5 (Back):  [Character Name, Role, Essential]\n- Slot 6 (Back):  [Character Name, Role, Essential]\n\n[EXECUTION NOTES]\n- Turn Routine:   [Turn 1: Skill A, Turn 2: Skill B...]\n- Target Omens:   [Trigger list: e.g. 50% Omen cancel conditions]\n- General Notes:  [Party synergies or key triggers]\n--------------------------\n```'
			},
			{
				title: 'Main Character Abilities Mapping',
				content: 'A complete team planner maps the MC\'s class and skills alongside general strategic notes. This guarantees you configure active class skills that align with your grid\'s charge attack frequency.'
			},
			{
				title: 'Defining Character Roles in Slots 0-5',
				content: 'Beyond frontline/backline slots, tracking unit roles provides strategic context. Setting Standard roles for active damage, Sacrifice roles (to purposely bring sub-members in), or Swap targets maps party transitions.'
			},
			{
				title: 'Auditing Element and Grid Links',
				content: 'To prevent mismatched setups, your team plan must verify that the party element matches the linked weapon grid. If a character element differs from the grid element, they will not receive key grid passive buffs.'
			}
		],
		faq: [
			{
				question: 'Can I copy this template for my private guides?',
				answer: 'Yes. The template is public and free to use in any format.'
			},
			{
				question: 'What does the "essential" character check verify?',
				answer: 'It flags units whose skills are critical to the team\'s rotation, making it easy to identify when a substitute unit is not viable.'
			},
			{
				question: 'How does the digital workspace help with this team template?',
				answer: 'The Roster Manager links your teams to your digital grid files and checks that all assigned characters are marked as owned in your database.'
			}
		]
	}
};
