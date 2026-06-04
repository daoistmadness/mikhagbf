export interface GBFContentSection {
	title: string;
	content: string;
}

export interface GBFFAQItem {
	question: string;
	answer: string;
}

export interface GBFPage {
	slug: string;
	title: string;
	metaDescription: string;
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
	}
};
