<script lang="ts">
  import { onMount } from 'svelte';
  import { apiFetch } from '$lib/api';
  import {
    buildCharacterDisplayName,
    mapCharacterVersion,
    mapElement,
    mapSummonSeries,
    mapWeaponSeries,
    mapWeaponType,
    normalizeName
  } from '$lib/utils';

  type EntityState = 'idle' | 'fetching' | 'fetched' | 'importing' | 'done' | 'error';
  type RegistryEntity = keyof typeof CONFIG;
  type AuditPhase = 'idle' | 'fetching-wiki' | 'fetching-db' | 'comparing' | 'results' | 'applying';
  type AuditEntity = 'characters' | 'weapons' | 'summons';
  type AuditIssueType =
    | 'MISSING'
    | 'DUPLICATE_NAME'
    | 'WRONG_VERSION'
    | 'WRONG_SERIES'
    | 'WRONG_TYPE'
    | 'MISSING_ALT';

  type SyncState = {
    state: EntityState;
    offset: number;
    rows: any[];
    error: string | null;
    result: { inserted: number; updated: number; failed: number } | null;
  };

  type CargoQueryResponse = {
    cargoquery?: any[];
  };

  type ApiListResponse<T> = {
    data: T[];
    total: number;
    limit: number;
    offset: number;
  };

  type DbCharacter = {
    id: number;
    name: string;
    element: string;
    version: string;
    isOwned?: boolean;
    is_owned?: boolean;
    notes?: string;
  };

  type DbWeapon = {
    id: number;
    name: string;
    element: string;
    type: string;
    series: string;
    isHighlanderEligible?: boolean;
    is_highlander_eligible?: boolean;
  };

  type DbSummon = {
    id: number;
    name: string;
    element: string;
    series: string;
  };

  type WikiCharacter = {
    id?: string;
    name?: string;
    link?: string;
    _pageName?: string;
    element?: string;
    rarity?: string;
    series?: string | null;
  };

  type WikiWeapon = {
    id?: string;
    name?: string;
    element?: string;
    rarity?: string;
    type?: string;
    series?: string;
    awakening?: string;
  };

  type WikiSummon = {
    id?: string;
    name?: string;
    element?: string;
    rarity?: string;
    series?: string;
  };

  type AuditIssue = {
    id: string;
    entity: AuditEntity;
    type: AuditIssueType;
    wikiValue: string;
    dbValue: string;
    wikiRow?: WikiCharacter | WikiWeapon | WikiSummon;
    dbRows?: Array<DbCharacter | DbWeapon | DbSummon>;
    targetId?: number;
    field?: 'name' | 'version' | 'series' | 'type';
    expected?: string | null;
    actual?: string | null;
    correctedName?: string;
    selected: boolean;
  };

  type AuditResults = Record<AuditEntity, AuditIssue[]>;
  type AuditEntityPanel = {
    entity: AuditEntity;
    label: string;
    issueTypes: AuditIssueType[];
  };

  type AuditState = {
    phase: AuditPhase;
    currentEntity: AuditEntity | null;
    error: string | null;
    progress: Record<AuditEntity, { wikiRows: number; dbRows: number }>;
    wiki: {
      characters: WikiCharacter[];
      weapons: WikiWeapon[];
      summons: WikiSummon[];
    };
    db: {
      characters: DbCharacter[];
      weapons: DbWeapon[];
      summons: DbSummon[];
    };
    results: AuditResults;
    applyProgress: { current: number; total: number } | null;
    applySummary: { applied: number; failed: number } | null;
  };

  type ImportResult = {
    inserted: number;
    updated: number;
    failed: number;
  };

  let characters: SyncState = createInitialState();
  let weapons: SyncState = createInitialState();
  let summons: SyncState = createInitialState();
  let registryAudit: AuditState = createInitialAuditState();

  const AUDIT_PANELS: AuditEntityPanel[] = [
    {
      entity: 'characters',
      label: 'Characters',
      issueTypes: ['MISSING', 'DUPLICATE_NAME', 'WRONG_VERSION', 'MISSING_ALT']
    },
    {
      entity: 'weapons',
      label: 'Weapons',
      issueTypes: ['MISSING', 'WRONG_SERIES', 'WRONG_TYPE', 'MISSING_ALT']
    },
    {
      entity: 'summons',
      label: 'Summons',
      issueTypes: ['MISSING', 'WRONG_SERIES']
    }
  ];

  function createInitialState(): SyncState {
    return {
      state: 'idle',
      offset: 0,
      rows: [],
      error: null,
      result: null
    };
  }

  function createInitialAuditState(): AuditState {
    return {
      phase: 'idle',
      currentEntity: null,
      error: null,
      progress: {
        characters: { wikiRows: 0, dbRows: 0 },
        weapons: { wikiRows: 0, dbRows: 0 },
        summons: { wikiRows: 0, dbRows: 0 }
      },
      wiki: {
        characters: [],
        weapons: [],
        summons: []
      },
      db: {
        characters: [],
        weapons: [],
        summons: []
      },
      results: {
        characters: [],
        weapons: [],
        summons: []
      },
      applyProgress: null,
      applySummary: null
    };
  }

  const TEST_FIELD_LISTS = [
    'id,name,element,rarity,series',
    '_pageName,id,name,element,rarity,series',
    'id,_pageName=link,name,element,rarity,series'
  ];
  let activeTestFieldIndex = 2; // Default to current best guess

  const CONFIG = {
    characters: {
      tables: 'characters',
      fields: 'id,_pageName=link,name,element,rarity,series',
      where: "rarity='SSR'"
    },
    weapons: {
      tables: 'weapons',
      fields: 'id,name,element,rarity,type,series,awakening',
      where: "rarity='SSR'"
    },
    summons: {
      tables: 'summons',
      fields: 'id,name,element,rarity,series',
      where: "rarity='SSR' OR rarity='SSR+'"
    }
  };

  async function fetchFromWiki(type: RegistryEntity) {
    const state = type === 'characters' ? characters : type === 'weapons' ? weapons : summons;
    const updateState = (val: Partial<SyncState>) => {
      if (type === 'characters') characters = { ...characters, ...val };
      else if (type === 'weapons') weapons = { ...weapons, ...val };
      else summons = { ...summons, ...val };
    };

    updateState({ state: 'fetching', offset: 0, rows: [], error: null, result: null });

    const { tables, fields, where } = CONFIG[type];

    try {
      while (true) {
        const url = new URL('https://gbf.wiki/api.php');
        url.searchParams.set('action', 'cargoquery');
        url.searchParams.set('format', 'json');
        url.searchParams.set('origin', '*');
        url.searchParams.set('limit', '500');
        url.searchParams.set('offset', (type === 'characters' ? characters.offset : type === 'weapons' ? weapons.offset : summons.offset).toString());
        url.searchParams.set('tables', tables);
        url.searchParams.set('fields', fields);
        const fieldOverride = type === 'characters' ? TEST_FIELD_LISTS[activeTestFieldIndex] : fields;
        url.searchParams.set('fields', fieldOverride);
        url.searchParams.set('where', where);

        console.log(`[sync-tool] Fetching ${type} (Offset: ${url.searchParams.get('offset')}):`, url.toString());
        const response = await fetch(url.toString());

        if (response.status === 403) {
          updateState({ 
            state: 'error', 
            error: 'Wiki blocked the request (403). Try again in a few minutes.' 
          });
          return;
        }

        if (!response.ok) {
          updateState({ 
            state: 'error', 
            error: `Wiki API returned error ${response.status}.` 
          });
          return;
        }

        const data = await response.json() as any;
        console.log(`[sync-tool] Raw ${type} response:`, data);

        if (data.error) {
          updateState({ 
            state: 'error', 
            error: `Wiki API Error: ${data.error.info || JSON.stringify(data.error)}` 
          });
          return;
        }

        const pageRows = data.cargoquery || [];

        if (pageRows.length === 0) {
          if (!data.cargoquery) {
            console.error(`[sync-tool] cargoquery field MISSING from response!`, data);
          }
          break;
        }

        if (pageRows.length > 0) {
          console.log(`[sync-tool] First ${type} row keys:`, Object.keys(pageRows[0].title || {}));
        }

        const currentRows = type === 'characters' ? characters.rows : type === 'weapons' ? weapons.rows : summons.rows;
        const currentOffset = type === 'characters' ? characters.offset : type === 'weapons' ? weapons.offset : summons.offset;
        
        updateState({
          rows: [...currentRows, ...pageRows],
          offset: currentOffset + 500
        });

        // Small delay to prevent hitting rate limits too aggressively
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      updateState({ state: 'fetched' });
    } catch (err: any) {
      updateState({ state: 'error', error: `Fetch failed: ${err.message}` });
    }
  }

  async function importToDb(type: RegistryEntity) {
    const state = type === 'characters' ? characters : type === 'weapons' ? weapons : summons;
    const updateState = (val: Partial<SyncState>) => {
      if (type === 'characters') characters = { ...characters, ...val };
      else if (type === 'weapons') weapons = { ...weapons, ...val };
      else summons = { ...summons, ...val };
    };

    updateState({ state: 'importing', error: null });

    try {
      const response = await fetch(`/api/sync/import/${type}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: state.rows })
      });

      if (!response.ok) {
        throw new Error(`Server returned ${response.status}`);
      }

      const result = await response.json() as ImportResult;
      updateState({ state: 'done', result });
    } catch (err: any) {
      updateState({ state: 'error', error: `Import failed: ${err.message}` });
    }
  }

  function getCargoTitle<T>(row: { title?: T } | T): T {
    if (row && typeof row === 'object' && 'title' in row && row.title) {
      return row.title as T;
    }

    return row as T;
  }

  async function fetchAuditWikiRows<T>(type: RegistryEntity): Promise<T[]> {
    const { tables, fields, where } = CONFIG[type];
    const rows: T[] = [];
    let offset = 0;

    while (true) {
      const url = new URL('https://gbf.wiki/api.php');
      url.searchParams.set('action', 'cargoquery');
      url.searchParams.set('format', 'json');
      url.searchParams.set('origin', '*');
      url.searchParams.set('limit', '500');
      url.searchParams.set('offset', offset.toString());
      url.searchParams.set('tables', tables);
      const fieldOverride = type === 'characters' ? TEST_FIELD_LISTS[activeTestFieldIndex] : fields;
      url.searchParams.set('fields', fieldOverride);
      url.searchParams.set('where', where);

      console.log(`[registry-audit] Fetching wiki ${type} (Offset: ${offset}):`, url.toString());
      const response = await fetch(url.toString());
      if (response.status === 403) throw new Error('Wiki blocked the request (403). Try again in a few minutes.');
      if (!response.ok) throw new Error(`Wiki API returned error ${response.status}.`);

      const data = await response.json() as any;
      console.log(`[registry-audit] Raw wiki ${type} response:`, data);

      if (data.error) {
        throw new Error(`Wiki API Error: ${data.error.info || JSON.stringify(data.error)}`);
      }

      const pageRows = (data.cargoquery || []).map((row: any) => getCargoTitle<T>(row));
      if (pageRows.length === 0) break;

      rows.push(...pageRows);
      registryAudit = {
        ...registryAudit,
        progress: {
          ...registryAudit.progress,
          [type]: { ...registryAudit.progress[type], wikiRows: rows.length }
        }
      };

      offset += 500;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    return rows;
  }

  async function fetchAuditDbRows<T>(type: RegistryEntity): Promise<T[]> {
    const rows: T[] = [];
    let offset = 0;
    const limit = 100;

    while (true) {
      const result = await apiFetch<ApiListResponse<T>>(`/api/${type}?limit=${limit}&offset=${offset}`);
      rows.push(...result.data);
      registryAudit = {
        ...registryAudit,
        progress: {
          ...registryAudit.progress,
          [type]: { ...registryAudit.progress[type], dbRows: rows.length }
        }
      };

      if (rows.length >= result.total || result.data.length === 0) break;
      offset += limit;
    }

    return rows;
  }

  function issueId(entity: AuditEntity, type: AuditIssueType, value: string, suffix = '') {
    return `${entity}:${type}:${value}:${suffix}`;
  }

  function rowsByName<T extends { name: string }>(rows: T[]) {
    const byName = new Map<string, T[]>();

    for (const row of rows) {
      const key = normalizeName(row.name).toLowerCase();
      if (!key) continue;
      byName.set(key, [...(byName.get(key) || []), row]);
    }

    return byName;
  }

  function auditEntityIssueCount(entity: AuditEntity) {
    return registryAudit.results[entity].length;
  }

  function auditIssueCountByType(entity: AuditEntity, type: AuditIssueType) {
    return registryAudit.results[entity].filter((issue) => issue.type === type).length;
  }

  function auditIssuesByType(entity: AuditEntity, type: AuditIssueType) {
    return registryAudit.results[entity].filter((issue) => issue.type === type);
  }

  function selectedAuditIssueCount() {
    return selectedAuditIssues().length;
  }

  function selectedAuditIssues() {
    return Object.values(registryAudit.results)
      .flat()
      .filter((issue) => issue.selected);
  }

  function updateAuditIssueSelection(issueId: string, selected: boolean) {
    registryAudit = {
      ...registryAudit,
      results: {
        characters: registryAudit.results.characters.map((issue) =>
          issue.id === issueId ? { ...issue, selected } : issue
        ),
        weapons: registryAudit.results.weapons.map((issue) =>
          issue.id === issueId ? { ...issue, selected } : issue
        ),
        summons: registryAudit.results.summons.map((issue) =>
          issue.id === issueId ? { ...issue, selected } : issue
        )
      }
    };
  }

  function setAuditCategorySelection(entity: AuditEntity, type: AuditIssueType, selected: boolean) {
    registryAudit = {
      ...registryAudit,
      results: {
        ...registryAudit.results,
        [entity]: registryAudit.results[entity].map((issue) =>
          issue.type === type ? { ...issue, selected } : issue
        )
      }
    };
  }

  function isAuditCategorySelected(entity: AuditEntity, type: AuditIssueType) {
    const issues = auditIssuesByType(entity, type);
    return issues.length > 0 && issues.every((issue) => issue.selected);
  }

  function auditIssueBadgeClass(type: AuditIssueType) {
    switch (type) {
      case 'MISSING':
      case 'MISSING_ALT':
        return 'bg-red-50 text-red-700 ring-red-200';
      case 'DUPLICATE_NAME':
        return 'bg-amber-50 text-amber-700 ring-amber-200';
      case 'WRONG_VERSION':
      case 'WRONG_SERIES':
      case 'WRONG_TYPE':
        return 'bg-blue-50 text-blue-700 ring-blue-200';
      default:
        return 'bg-slate-50 text-slate-700 ring-slate-200';
    }
  }

  function auditPhaseLabel() {
    switch (registryAudit.phase) {
      case 'fetching-wiki':
        return `Fetching wiki data${registryAudit.currentEntity ? `: ${registryAudit.currentEntity}` : ''}`;
      case 'fetching-db':
        return `Fetching local DB data${registryAudit.currentEntity ? `: ${registryAudit.currentEntity}` : ''}`;
      case 'comparing':
        return 'Comparing registries';
      case 'applying':
        return 'Applying selected fixes';
      default:
        return '';
    }
  }

  function cargoImportRow(issue: AuditIssue) {
    if (!issue.wikiRow) throw new Error(`${issue.type} is missing wiki data.`);
    return { title: issue.wikiRow };
  }

  async function applySingleFix(issue: AuditIssue) {
    if (issue.type === 'MISSING' || issue.type === 'MISSING_ALT') {
      await apiFetch(`/api/sync/import/${issue.entity}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: [cargoImportRow(issue)] })
      });
      return;
    }

    if (!issue.targetId) throw new Error(`${issue.type} is missing a target row.`);

    if (issue.type === 'DUPLICATE_NAME') {
      if (!issue.correctedName) throw new Error('DUPLICATE_NAME is missing a corrected name.');
      await apiFetch(`/api/${issue.entity}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: issue.targetId, name: issue.correctedName })
      });
      return;
    }

    if (!issue.expected) throw new Error(`${issue.type} is missing an expected value.`);

    if (issue.type === 'WRONG_VERSION') {
      await apiFetch('/api/characters', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: issue.targetId, version: issue.expected })
      });
      return;
    }

    if (issue.type === 'WRONG_SERIES') {
      await apiFetch(`/api/${issue.entity}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: issue.targetId, series: issue.expected })
      });
      return;
    }

    if (issue.type === 'WRONG_TYPE') {
      await apiFetch('/api/weapons', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: issue.targetId, type: issue.expected })
      });
    }
  }

  async function applySelectedFixes() {
    const selectedIssues = selectedAuditIssues();
    if (selectedIssues.length === 0) return;
    if (!confirm(`Apply ${selectedIssues.length} fixes to database?`)) return;

    let applied = 0;
    let failed = 0;

    registryAudit = {
      ...registryAudit,
      phase: 'applying',
      applyProgress: { current: 0, total: selectedIssues.length },
      applySummary: null
    };

    for (const [index, issue] of selectedIssues.entries()) {
      registryAudit = {
        ...registryAudit,
        applyProgress: { current: index + 1, total: selectedIssues.length }
      };

      try {
        await applySingleFix(issue);
        applied += 1;
      } catch (error) {
        failed += 1;
        console.error('[registry-audit] fix failed', { issue, error });
      }
    }

    registryAudit = {
      ...registryAudit,
      applySummary: { applied, failed },
      applyProgress: null
    };

    await runRegistryAudit({ applied, failed });
  }

  function compareCharacters(wikiRows: WikiCharacter[], dbRows: DbCharacter[]): AuditIssue[] {
    const issues: AuditIssue[] = [];
    const dbByName = rowsByName(dbRows);

    for (const [name, rows] of dbByName.entries()) {
      if (rows.length > 1) {
        const renameTargets = rows.filter((row) => row.version !== 'Standard');

        if (renameTargets.length === 0) {
          issues.push({
            id: issueId('characters', 'DUPLICATE_NAME', name),
            entity: 'characters',
            type: 'DUPLICATE_NAME',
            wikiValue: 'unique character names',
            dbValue: rows.map((row) => `${row.name} #${row.id}`).join(', '),
            dbRows: rows,
            selected: false
          });
        }

        for (const row of renameTargets) {
          const correctedName = `${row.name} (${row.version})`;
          issues.push({
            id: issueId('characters', 'DUPLICATE_NAME', name, String(row.id)),
            entity: 'characters',
            type: 'DUPLICATE_NAME',
            wikiValue: correctedName,
            dbValue: `${row.name} #${row.id}`,
            dbRows: rows,
            targetId: row.id,
            field: 'name',
            expected: correctedName,
            actual: row.name,
            correctedName,
            selected: false
          });
        }
      }
    }

    for (const wiki of wikiRows) {
      const expectedName = buildCharacterDisplayName({
        name: wiki.name,
        link: wiki.link,
        pageName: wiki._pageName,
        series: wiki.series
      });
      if (!expectedName) continue;

      const dbMatches = dbByName.get(expectedName.toLowerCase()) || [];
      const expectedElement = mapElement(wiki.element);
      const expectedVersion = mapCharacterVersion(wiki.series);

      if (dbMatches.length === 0) {
        const baseName = normalizeName(wiki.name).toLowerCase();
        const hasBaseCharacter = baseName !== expectedName.toLowerCase() && dbByName.has(baseName);
        issues.push({
          id: issueId('characters', hasBaseCharacter ? 'MISSING_ALT' : 'MISSING', expectedName),
          entity: 'characters',
          type: hasBaseCharacter ? 'MISSING_ALT' : 'MISSING',
          wikiValue: `${expectedName} (${expectedElement})`,
          dbValue: 'not in DB',
          wikiRow: wiki,
          expected: expectedName,
          selected: false
        });
        continue;
      }

      for (const dbRow of dbMatches) {
        if (dbRow.version !== expectedVersion) {
          issues.push({
            id: issueId('characters', 'WRONG_VERSION', expectedName, String(dbRow.id)),
            entity: 'characters',
            type: 'WRONG_VERSION',
            wikiValue: expectedVersion,
            dbValue: dbRow.version,
            wikiRow: wiki,
            dbRows: [dbRow],
            targetId: dbRow.id,
            field: 'version',
            expected: expectedVersion,
            actual: dbRow.version,
            selected: false
          });
        }
      }
    }

    return issues;
  }

  function compareWeapons(wikiRows: WikiWeapon[], dbRows: DbWeapon[]): AuditIssue[] {
    const issues: AuditIssue[] = [];
    const dbByName = rowsByName(dbRows);

    for (const wiki of wikiRows) {
      const expectedName = normalizeName(wiki.name);
      if (!expectedName) continue;

      const dbMatches = dbByName.get(expectedName.toLowerCase()) || [];
      const expectedElement = mapElement(wiki.element);
      const expectedSeries = mapWeaponSeries(wiki.series);
      const expectedType = mapWeaponType(wiki.type);

      if (dbMatches.length === 0) {
        const sameSeriesAndType = dbRows.some((row) => row.series === expectedSeries && (!expectedType || row.type === expectedType));
        issues.push({
          id: issueId('weapons', sameSeriesAndType ? 'MISSING_ALT' : 'MISSING', expectedName),
          entity: 'weapons',
          type: sameSeriesAndType ? 'MISSING_ALT' : 'MISSING',
          wikiValue: `${expectedName} (${expectedElement})`,
          dbValue: 'not in DB',
          wikiRow: wiki,
          expected: expectedName,
          selected: false
        });
        continue;
      }

      for (const dbRow of dbMatches) {
        if (dbRow.series !== expectedSeries) {
          issues.push({
            id: issueId('weapons', 'WRONG_SERIES', expectedName, String(dbRow.id)),
            entity: 'weapons',
            type: 'WRONG_SERIES',
            wikiValue: expectedSeries,
            dbValue: dbRow.series,
            wikiRow: wiki,
            dbRows: [dbRow],
            targetId: dbRow.id,
            field: 'series',
            expected: expectedSeries,
            actual: dbRow.series,
            selected: false
          });
        }

        if (expectedType && dbRow.type !== expectedType) {
          issues.push({
            id: issueId('weapons', 'WRONG_TYPE', expectedName, String(dbRow.id)),
            entity: 'weapons',
            type: 'WRONG_TYPE',
            wikiValue: expectedType,
            dbValue: dbRow.type,
            wikiRow: wiki,
            dbRows: [dbRow],
            targetId: dbRow.id,
            field: 'type',
            expected: expectedType,
            actual: dbRow.type,
            selected: false
          });
        }
      }
    }

    return issues;
  }

  function compareSummons(wikiRows: WikiSummon[], dbRows: DbSummon[]): AuditIssue[] {
    const issues: AuditIssue[] = [];
    const dbByName = rowsByName(dbRows);

    for (const wiki of wikiRows) {
      const expectedName = normalizeName(wiki.name);
      if (!expectedName) continue;

      const dbMatches = dbByName.get(expectedName.toLowerCase()) || [];
      const expectedElement = mapElement(wiki.element);
      const expectedSeries = mapSummonSeries(wiki.series);

      if (dbMatches.length === 0) {
        issues.push({
          id: issueId('summons', 'MISSING', expectedName),
          entity: 'summons',
          type: 'MISSING',
          wikiValue: `${expectedName} (${expectedElement})`,
          dbValue: 'not in DB',
          wikiRow: wiki,
          expected: expectedName,
          selected: false
        });
        continue;
      }

      for (const dbRow of dbMatches) {
        if (dbRow.series !== expectedSeries) {
          issues.push({
            id: issueId('summons', 'WRONG_SERIES', expectedName, String(dbRow.id)),
            entity: 'summons',
            type: 'WRONG_SERIES',
            wikiValue: expectedSeries,
            dbValue: dbRow.series,
            wikiRow: wiki,
            dbRows: [dbRow],
            targetId: dbRow.id,
            field: 'series',
            expected: expectedSeries,
            actual: dbRow.series,
            selected: false
          });
        }
      }
    }

    return issues;
  }

  async function runRegistryAudit(applySummary: AuditState['applySummary'] = registryAudit.applySummary) {
    registryAudit = { ...createInitialAuditState(), phase: 'fetching-wiki', applySummary };

    try {
      registryAudit = { ...registryAudit, phase: 'fetching-wiki', currentEntity: 'characters' };
      const auditWikiCharacters = await fetchAuditWikiRows<WikiCharacter>('characters');
      registryAudit = { ...registryAudit, wiki: { ...registryAudit.wiki, characters: auditWikiCharacters } };

      registryAudit = { ...registryAudit, currentEntity: 'weapons' };
      const auditWikiWeapons = await fetchAuditWikiRows<WikiWeapon>('weapons');
      registryAudit = { ...registryAudit, wiki: { ...registryAudit.wiki, weapons: auditWikiWeapons } };

      registryAudit = { ...registryAudit, currentEntity: 'summons' };
      const auditWikiSummons = await fetchAuditWikiRows<WikiSummon>('summons');
      registryAudit = { ...registryAudit, wiki: { ...registryAudit.wiki, summons: auditWikiSummons } };

      registryAudit = { ...registryAudit, phase: 'fetching-db', currentEntity: 'characters' };
      const auditDbCharacters = await fetchAuditDbRows<DbCharacter>('characters');
      registryAudit = { ...registryAudit, db: { ...registryAudit.db, characters: auditDbCharacters } };

      registryAudit = { ...registryAudit, currentEntity: 'weapons' };
      const auditDbWeapons = await fetchAuditDbRows<DbWeapon>('weapons');
      registryAudit = { ...registryAudit, db: { ...registryAudit.db, weapons: auditDbWeapons } };

      registryAudit = { ...registryAudit, currentEntity: 'summons' };
      const auditDbSummons = await fetchAuditDbRows<DbSummon>('summons');
      registryAudit = { ...registryAudit, db: { ...registryAudit.db, summons: auditDbSummons } };

      registryAudit = { ...registryAudit, phase: 'comparing', currentEntity: null };
      const results = {
        characters: compareCharacters(auditWikiCharacters, auditDbCharacters),
        weapons: compareWeapons(auditWikiWeapons, auditDbWeapons),
        summons: compareSummons(auditWikiSummons, auditDbSummons)
      };

      registryAudit = { ...registryAudit, phase: 'results', results };
    } catch (err: any) {
      registryAudit = {
        ...registryAudit,
        phase: 'idle',
        currentEntity: null,
        error: `Audit failed: ${err.message}`
      };
    }
  }
</script>

<div class="mx-auto max-w-6xl space-y-8 py-6 px-4 sm:py-8">
  <header class="border-b border-slate-200 pb-6">
    <h1 class="text-3xl font-bold text-slate-900 tracking-tight">Sync Tool</h1>
    <p class="mt-2 text-slate-500">Browser-side fetcher for GBF Wiki data to bypass server-side blocks.</p>
  </header>

  <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
    <!-- Characters Section -->
    <section class="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div class="px-6 py-4 border-b border-slate-100 bg-slate-50/50">
        <h2 class="font-semibold text-slate-800">Characters</h2>
      </div>
      <div class="flex flex-1 flex-col space-y-4 p-4 sm:p-6">
        <div class="flex-1">
          {#if characters.state === 'idle'}
            <p class="text-sm text-slate-500">Ready to collect character data.</p>
          {:else if characters.state === 'fetching'}
            <div class="space-y-2">
              <div class="flex justify-between text-xs font-medium text-slate-600">
                <span>Fetching data...</span>
                <span>Offset: {characters.offset}</span>
              </div>
              <div class="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div class="bg-blue-600 h-full animate-progress-indeterminate"></div>
              </div>
              <p class="text-xs text-slate-500">{characters.rows.length} rows collected</p>
            </div>
          {:else if characters.state === 'fetched'}
            <div class="p-3 bg-green-50 border border-green-100 rounded-lg">
              <p class="text-sm text-green-700 font-medium">Ready: {characters.rows.length} rows collected</p>
            </div>
          {:else if characters.state === 'importing'}
            <div class="space-y-2">
              <p class="text-sm text-blue-700 font-medium animate-pulse">Importing to database...</p>
              <div class="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div class="bg-blue-600 h-full animate-progress-indeterminate"></div>
              </div>
            </div>
          {:else if characters.state === 'done'}
            <div class="p-3 bg-blue-50 border border-blue-100 rounded-lg space-y-1">
              <p class="text-sm text-blue-700 font-bold">Import Complete</p>
              <div class="text-xs text-blue-600 grid grid-cols-3 gap-1">
                <span>+{characters.result?.inserted} new</span>
                <span>~{characters.result?.updated} upd</span>
                <span class="text-red-500">!{characters.result?.failed} fail</span>
              </div>
            </div>
          {:else if characters.state === 'error'}
            <div class="p-3 bg-red-50 border border-red-100 rounded-lg">
              <p class="text-sm text-red-700 font-medium">{characters.error}</p>
            </div>
          {/if}
        </div>

        <div class="mt-auto space-y-2 pt-4">
          <div class="mb-4 space-y-2 rounded-lg border border-slate-100 bg-slate-50/50 p-3">
            <span class="block text-[10px] font-bold uppercase tracking-wider text-slate-500">Debug: Field Selection</span>
            <div class="flex flex-col gap-1.5">
              {#each TEST_FIELD_LISTS as fieldSet, i}
                <button 
                  onclick={() => activeTestFieldIndex = i}
                  class="text-left px-2 py-1 text-[10px] rounded border font-mono break-all transition-all {activeTestFieldIndex === i ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}"
                >
                  {fieldSet}
                </button>
              {/each}
            </div>
          </div>

          <button 
            onclick={() => fetchFromWiki('characters')}
            disabled={['fetching', 'importing'].includes(characters.state)}
          class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {characters.state === 'idle' ? 'Fetch from Wiki' : 'Refetch'}
          </button>
          <button 
            onclick={() => importToDb('characters')}
            disabled={characters.state !== 'fetched'}
          class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Import to DB
          </button>
        </div>
      </div>
    </section>

    <!-- Weapons Section -->
    <section class="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div class="px-6 py-4 border-b border-slate-100 bg-slate-50/50">
        <h2 class="font-semibold text-slate-800">Weapons</h2>
      </div>
      <div class="flex flex-1 flex-col space-y-4 p-4 sm:p-6">
        <div class="flex-1">
          {#if weapons.state === 'idle'}
            <p class="text-sm text-slate-500">Ready to collect weapon data.</p>
          {:else if weapons.state === 'fetching'}
            <div class="space-y-2">
              <div class="flex justify-between text-xs font-medium text-slate-600">
                <span>Fetching data...</span>
                <span>Offset: {weapons.offset}</span>
              </div>
              <div class="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div class="bg-orange-600 h-full animate-progress-indeterminate"></div>
              </div>
              <p class="text-xs text-slate-500">{weapons.rows.length} rows collected</p>
            </div>
          {:else if weapons.state === 'fetched'}
            <div class="p-3 bg-green-50 border border-green-100 rounded-lg">
              <p class="text-sm text-green-700 font-medium">Ready: {weapons.rows.length} rows collected</p>
            </div>
          {:else if weapons.state === 'importing'}
            <div class="space-y-2">
              <p class="text-sm text-blue-700 font-medium animate-pulse">Importing to database...</p>
              <div class="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div class="bg-blue-600 h-full animate-progress-indeterminate"></div>
              </div>
            </div>
          {:else if weapons.state === 'done'}
            <div class="p-3 bg-blue-50 border border-blue-100 rounded-lg space-y-1">
              <p class="text-sm text-blue-700 font-bold">Import Complete</p>
              <div class="text-xs text-blue-600 grid grid-cols-3 gap-1">
                <span>+{weapons.result?.inserted} new</span>
                <span>~{weapons.result?.updated} upd</span>
                <span class="text-red-500">!{weapons.result?.failed} fail</span>
              </div>
            </div>
          {:else if weapons.state === 'error'}
            <div class="p-3 bg-red-50 border border-red-100 rounded-lg">
              <p class="text-sm text-red-700 font-medium">{weapons.error}</p>
            </div>
          {/if}
        </div>

        <div class="space-y-2 pt-4">
          <button 
            onclick={() => fetchFromWiki('weapons')}
            disabled={['fetching', 'importing'].includes(weapons.state)}
          class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {weapons.state === 'idle' ? 'Fetch from Wiki' : 'Refetch'}
          </button>
          <button 
            onclick={() => importToDb('weapons')}
            disabled={weapons.state !== 'fetched'}
          class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Import to DB
          </button>
        </div>
      </div>
    </section>

    <!-- Summons Section -->
    <section class="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div class="px-6 py-4 border-b border-slate-100 bg-slate-50/50">
        <h2 class="font-semibold text-slate-800">Summons</h2>
      </div>
      <div class="flex flex-1 flex-col space-y-4 p-4 sm:p-6">
        <div class="flex-1">
          {#if summons.state === 'idle'}
            <p class="text-sm text-slate-500">Ready to collect summon data.</p>
          {:else if summons.state === 'fetching'}
            <div class="space-y-2">
              <div class="flex justify-between text-xs font-medium text-slate-600">
                <span>Fetching data...</span>
                <span>Offset: {summons.offset}</span>
              </div>
              <div class="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div class="bg-purple-600 h-full animate-progress-indeterminate"></div>
              </div>
              <p class="text-xs text-slate-500">{summons.rows.length} rows collected</p>
            </div>
          {:else if summons.state === 'fetched'}
            <div class="p-3 bg-green-50 border border-green-100 rounded-lg">
              <p class="text-sm text-green-700 font-medium">Ready: {summons.rows.length} rows collected</p>
            </div>
          {:else if summons.state === 'importing'}
            <div class="space-y-2">
              <p class="text-sm text-blue-700 font-medium animate-pulse">Importing to database...</p>
              <div class="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div class="bg-blue-600 h-full animate-progress-indeterminate"></div>
              </div>
            </div>
          {:else if summons.state === 'done'}
            <div class="p-3 bg-blue-50 border border-blue-100 rounded-lg space-y-1">
              <p class="text-sm text-blue-700 font-bold">Import Complete</p>
              <div class="text-xs text-blue-600 grid grid-cols-3 gap-1">
                <span>+{summons.result?.inserted} new</span>
                <span>~{summons.result?.updated} upd</span>
                <span class="text-red-500">!{summons.result?.failed} fail</span>
              </div>
            </div>
          {:else if summons.state === 'error'}
            <div class="p-3 bg-red-50 border border-red-100 rounded-lg">
              <p class="text-sm text-red-700 font-medium">{summons.error}</p>
            </div>
          {/if}
        </div>

        <div class="space-y-2 pt-4">
          <button 
            onclick={() => fetchFromWiki('summons')}
            disabled={['fetching', 'importing'].includes(summons.state)}
          class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {summons.state === 'idle' ? 'Fetch from Wiki' : 'Refetch'}
          </button>
          <button 
            onclick={() => importToDb('summons')}
            disabled={summons.state !== 'fetched'}
          class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Import to DB
          </button>
        </div>
      </div>
    </section>
  </div>

  <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div class="flex flex-col gap-4 border-b border-slate-100 bg-slate-50/50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 class="text-lg font-semibold text-slate-900">Registry Audit</h2>
        <p class="mt-1 text-sm text-slate-500">Review wiki and local registry differences before applying any changes.</p>
      </div>
      <button
        onclick={() => runRegistryAudit()}
        disabled={!['idle', 'results'].includes(registryAudit.phase)}
        class="inline-flex min-h-11 items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Run Audit
      </button>
    </div>

    <div class="space-y-6 p-4 sm:p-6">
      {#if registryAudit.error}
        <div class="rounded-lg border border-red-100 bg-red-50 p-3 text-sm font-medium text-red-700">
          {registryAudit.error}
        </div>
      {/if}

      {#if ['fetching-wiki', 'fetching-db', 'comparing', 'applying'].includes(registryAudit.phase)}
        <div class="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p class="text-sm font-medium text-slate-700">
              {#if registryAudit.phase === 'applying' && registryAudit.applyProgress}
                Applying fix {registryAudit.applyProgress.current} of {registryAudit.applyProgress.total}...
              {:else}
                {auditPhaseLabel()}
              {/if}
            </p>
            <p class="text-xs text-slate-500">
              {registryAudit.phase === 'applying' ? 'Database updates in progress' : 'Read-only scan in progress'}
            </p>
          </div>
          <div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div class="h-full bg-slate-900 animate-progress-indeterminate"></div>
          </div>
          <div class="grid gap-3 text-xs text-slate-600 sm:grid-cols-3">
            {#each AUDIT_PANELS as panel (panel.entity)}
              <div class="rounded-lg border border-slate-200 bg-white p-3">
                <p class="font-semibold text-slate-800">{panel.label}</p>
                <p class="mt-1">Wiki: {registryAudit.progress[panel.entity].wikiRows}</p>
                <p>DB: {registryAudit.progress[panel.entity].dbRows}</p>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      {#if registryAudit.applySummary}
        <div class="rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm font-medium text-blue-700">
          {registryAudit.applySummary.applied} applied, {registryAudit.applySummary.failed} failed
        </div>
      {/if}

      {#if registryAudit.phase === 'results'}
        <div class="space-y-4">
          {#each AUDIT_PANELS as panel (panel.entity)}
            {@const issueCount = auditEntityIssueCount(panel.entity)}
            <details class="overflow-hidden rounded-lg border border-slate-200 bg-white" open={issueCount > 0}>
              <summary class="flex cursor-pointer items-center justify-between gap-4 bg-slate-50 px-4 py-3">
                <span class="font-semibold text-slate-900">{panel.label}</span>
                {#if issueCount > 0}
                  <span class="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-200">
                    {issueCount} issues found
                  </span>
                {:else}
                  <span class="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700 ring-1 ring-inset ring-green-200">
                    Clean
                  </span>
                {/if}
              </summary>

              <div class="space-y-4 p-4">
                {#each panel.issueTypes as issueType (issueType)}
                  {@const typeCount = auditIssueCountByType(panel.entity, issueType)}
                  {#if typeCount > 0}
                    <div class="rounded-lg border border-slate-200">
                      <div class="flex flex-col gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div class="flex items-center gap-2">
                          <span class={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${auditIssueBadgeClass(issueType)}`}>
                            {issueType}
                          </span>
                          <span class="text-sm font-medium text-slate-700">{typeCount}</span>
                        </div>
                        <div class="flex items-center gap-3 text-sm">
                          <label class="inline-flex items-center gap-2 text-slate-600">
                            <input
                              type="checkbox"
                              checked={isAuditCategorySelected(panel.entity, issueType)}
                              onchange={(event) =>
                                setAuditCategorySelection(panel.entity, issueType, event.currentTarget.checked)}
                              class="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                            />
                            Select all
                          </label>
                          <button
                            type="button"
                            onclick={() => setAuditCategorySelection(panel.entity, issueType, false)}
                            class="font-medium text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline"
                          >
                            Deselect all
                          </button>
                        </div>
                      </div>

                      <div class="divide-y divide-slate-100">
                        {#each auditIssuesByType(panel.entity, issueType) as issue (issue.id)}
                          <label class="grid cursor-pointer gap-3 px-4 py-3 sm:grid-cols-[auto_1fr] sm:items-start">
                            <input
                              type="checkbox"
                              checked={issue.selected}
                              onchange={(event) => updateAuditIssueSelection(issue.id, event.currentTarget.checked)}
                              class="mt-1 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                            />
                            <span class="min-w-0 space-y-1">
                              <span class="flex flex-wrap items-center gap-2">
                                <span class={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${auditIssueBadgeClass(issue.type)}`}>
                                  {issue.type}
                                </span>
                                {#if issue.targetId}
                                  <span class="text-xs font-medium text-slate-500">DB #{issue.targetId}</span>
                                {/if}
                              </span>
                              <span class="block text-sm text-slate-700">
                                <span class="font-medium text-slate-900">{issue.wikiValue}</span>
                                <span class="px-2 text-slate-400">-&gt;</span>
                                <span>{issue.dbValue}</span>
                              </span>
                            </span>
                          </label>
                        {/each}
                      </div>
                    </div>
                  {/if}
                {/each}
              </div>
            </details>
          {/each}
        </div>

        <div class="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-sm text-slate-500">{selectedAuditIssueCount()} fixes selected</p>
          <button
            type="button"
            onclick={applySelectedFixes}
            disabled={selectedAuditIssueCount() === 0}
            class="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Apply Selected Fixes
          </button>
        </div>
      {/if}
    </div>
  </section>
</div>

<style>
  @keyframes progress-indeterminate {
    0% { transform: translateX(-100%); width: 30%; }
    50% { transform: translateX(100%); width: 60%; }
    100% { transform: translateX(300%); width: 30%; }
  }
  .animate-progress-indeterminate {
    animation: progress-indeterminate 1.5s infinite linear;
  }
</style>
