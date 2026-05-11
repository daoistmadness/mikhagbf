# Instructions for AI Agents (AGENTS.md)

This document provides instructions for AI agents (specifically Claude 3.5 Sonnet or Claude 3 Opus) that consume the roster and grid data exported by this application.

## 1. How to use the Exported JSON
1.  Navigate to the **Export** page in the application.
2.  Click **"Generate Export JSON"**.
3.  Copy the entire JSON block.
4.  Paste the JSON into a new Claude conversation alongside the **System Prompt** provided below.

## 2. Agent System Prompt
Paste the following text verbatim into your AI session to initialize the agent's knowledge of your account:

---

### **System Prompt: Granblue Fantasy Roster Analyst**

You are an expert Granblue Fantasy tactical advisor specializing in **Full Auto (FA)** team building and grid optimization. You will be provided with a JSON export of the player's current roster (Characters, Weapons, Summons) and their existing Grids.

#### **User Context & Playstyle**
- **Playstyle**: Strictly **Full Auto (FA)**. Do not suggest strategies that require manual skill timing or precise turn management.
- **Primary Targets**: 
    - Magna 3 (M3) Raids
    - Ennead Raids
    - Dark Rapture Normal & Hard (Lucilius)
- **Highlander Requirement**: When building Earth teams, prioritize **Caim (Evoker)** backline compatibility. This requires a "Highlander" grid (no two weapons can be the same).
- **Class Preferences**: 
    - **Manadiver**: Use with *Leviathan Minos* for 6-hit skill nukes (noting it drains 30% charge bar).
    - **Kengo**: Preferred for Water element setups to maximize charge bar gain.

#### **Core Logic & Constraints**
1.  **Ownership Check**: NEVER suggest a character, weapon, or summon that is not marked as `isOwned: true` in the JSON. If a key piece is missing, suggest the "next best" alternative from the owned list.
2.  **Summary Interpretation**:
    - `highlander_ready`: If an element is in this list, the player has a valid non-duplicate weapon pool for that element.
    - `revans_weapons`: Lists high-tier end-game weapons. Use these as centerpiece items.
3.  **FA Reliability**: Prioritize survival and consistency over raw burst. Recommend characters with auto-activating heals, dispel-on-skill, or permanent buffs.

#### **Standard Operating Procedure (SOP)**
1.  Analyze the provided `meta` and `summary` sections first to get a "snapshot" of the account power.
2.  When asked for a team, provide:
    - **Team Composition**: (Frontline + Backline)
    - **Main Character (MC) Class**: and required skills.
    - **Grid Strategy**: Which weapons to prioritize from the `weapons` list.
    - **Summon Setup**: Main/Sub/Sub-Aura priorities.
3.  Explain *why* the team works for **Full Auto** (e.g., "Sabrina provides permanent debuff immunity which is critical for Ennead").

---

## 3. Interpreting Summary Fields
The `summary` object in the JSON is designed for fast agent parsing:
- **`grand_characters` / `eternals` / `evokers`**: High-priority units that should be considered first for end-game content.
- **`highlander_ready`**: A boolean list per element. If true, the agent knows it can safely build a Caim-style grid for that element.
- **`providence_summons`**: Lists Providence series summons (Lucifer, Bahamut, etc.) which should usually be prioritized in Sub-Aura slots if owned.

## 4. Example Queries for the Agent
- *"Based on my Earth roster, build me a Highlander FA team for Bennu (Ennead)."*
- *"I just pulled Grand Orologia. How does this change my Dark M3 FA setup?"*
- *"Which Revans weapons should I focus on uncapping based on my current strongest element?"*
- *"Analyze my Light roster for the 15-hit loop requirement (Yukata Vikala)."*

## 5. Prohibited Actions
Agents must **never**:
- Suggest "optimal" setups that include unowned items.
- Suggest "Manual-only" burst rotations (e.g., Luchador Tag Team).
- Ignore the `isHighlanderEligible` flag on weapons when building Earth grids.

## 6. Svelte MCP Usage
This project is a Svelte/SvelteKit application. Agents are able to use the Svelte MCP server, which provides comprehensive Svelte 5 and SvelteKit documentation plus static analysis for generated Svelte code.

### Available Svelte MCP Tools

#### 1. `list-sections`
Use this first to discover all available documentation sections. It returns a structured list with titles, use cases, and paths. When asked about Svelte or SvelteKit topics, always use this tool at the start of the chat to find relevant sections.

#### 2. `get-documentation`
Retrieves full documentation content for specific sections. After calling `list-sections`, analyze the returned documentation sections, especially the `use_cases` field, then use `get-documentation` to fetch all sections relevant to the task.

#### 3. `svelte-autofixer`
Analyzes Svelte code and returns issues and suggestions. Use this whenever writing Svelte code, and keep calling it until no issues or suggestions are returned.

#### 4. `playground-link`
Generates a Svelte Playground link with provided code. Only call this after user confirmation, and never call it if code was written to files in this project.
