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
  import {
    createAuditWarning,
    defaultAuditFields,
    fetchAuditWikiWindow,
    getCargoTitle,
    wikiRowLabel,
    WIKI_AUDIT_PROXY_ENDPOINT,
    WIKI_AUDIT_BATCH_LIMIT,
    WIKI_CARGO_CONFIG
  } from '$lib/wiki-audit';
  import type { AuditWarning, AuditEntity, RegistryEntity, WikiBatchResult, WikiRequestOpts } from '$lib/wiki-audit';
  import {
    parseCharacterWikiDetailsHtml,
    type CharacterWikiDetails
  } from '$lib/wiki-character-details';

  type EntityState = 'idle' | 'fetching' | 'fetched' | 'importing' | 'done' | 'error';
  type AuditPhase = 'idle' | 'fetching-wiki' | 'fetching-db' | 'comparing' | 'results' | 'applying';
  type AuditIssueType =
    | 'MISSING'
    | 'DUPLICATE_NAME'
    | 'WRONG_VERSION'
    | 'WRONG_SERIES'
    | 'WRONG_TYPE'
    | 'MISSING_ALT';

  // AuditWarning and CargoQueryResponse are imported from $lib/wiki-audit

  type SyncState = {
    state: EntityState;
    offset: number;
    rows: any[];
    error: string | null;
    result: { inserted: number; updated: number; failed: number } | null;
    detailProgress: { current: number; total: number } | null;
    imageProgress: { reused: number; synced: number; preserved: number; missing: number; failed: number; total: number } | null;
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
    style_name?: string | null;
    wiki_details?: CharacterWikiDetails | null;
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
    warnings: AuditWarning[];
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
  let includeCharacterDetails = false;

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
      result: null,
      detailProgress: null,
      imageProgress: null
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
      warnings: [],
      applyProgress: null,
      applySummary: null
    };
  }

  function sleep(ms: number) {
    return new Promise<void>((resolve) => globalThis.setTimeout(resolve, ms));
  }

  function auditFieldOverride(type: RegistryEntity, compact = false) {
    if (type === 'characters') {
      return compact ? defaultAuditFields('characters', true) : TEST_FIELD_LISTS[activeTestFieldIndex];
    }
    return defaultAuditFields(type, compact);
  }

  const TEST_FIELD_LISTS = [
    'id,_pageName=link,name,element,rarity,series'
  ];
  let activeTestFieldIndex = 0;

  // Re-export CONFIG alias for the legacy fetchFromWiki sync path.
  const CONFIG = WIKI_CARGO_CONFIG;

  function wikiProxyUrl() {
    const origin = typeof globalThis.location?.origin === 'string' ? globalThis.location.origin : 'http://127.0.0.1';
    return new URL(WIKI_AUDIT_PROXY_ENDPOINT, origin);
  }

  async function fetchFromWiki(type: RegistryEntity) {
    const state = type === 'characters' ? characters : type === 'weapons' ? weapons : summons;
    const updateState = (val: Partial<SyncState>) => {
      if (type === 'characters') characters = { ...characters, ...val };
      else if (type === 'weapons') weapons = { ...weapons, ...val };
      else summons = { ...summons, ...val };
    };

    updateState({ state: 'fetching', offset: 0, rows: [], error: null, result: null, detailProgress: null });

    const { tables, fields, where } = CONFIG[type];

    try {
      while (true) {
        const url = wikiProxyUrl();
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

      if (type === 'characters' && includeCharacterDetails) {
        await enrichCharacterRowsWithDetails(updateState);
      }

      updateState({ state: 'fetched', detailProgress: null });
    } catch (err: any) {
      updateState({ state: 'error', error: `Fetch failed: ${err.message}`, detailProgress: null });
    }
  }

  function characterPageTitle(row: { title?: WikiCharacter }) {
    const title = row.title;
    return title?._pageName?.trim() || title?.link?.trim() || title?.name?.trim() || '';
  }

  function characterSourceUrl(pageTitle: string) {
    return `https://gbf.wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_')).replace(/%2F/g, '/')}`;
  }

  async function fetchCharacterDetails(row: { title?: WikiCharacter }): Promise<CharacterWikiDetails | null> {
    const pageTitle = characterPageTitle(row);
    if (!pageTitle) return null;

    const url = wikiProxyUrl();
    url.searchParams.set('action', 'parse');
    url.searchParams.set('format', 'json');
    url.searchParams.set('origin', '*');
    url.searchParams.set('prop', 'text');
    url.searchParams.set('redirects', '1');
    url.searchParams.set('page', pageTitle);

    const response = await fetch(url.toString(), { cache: 'no-store' });
    if (!response.ok) return null;

    const data = await response.json() as any;
    const html = data?.parse?.text?.['*'];
    if (typeof html !== 'string') return null;

    const parsedPageTitle = typeof data?.parse?.title === 'string' ? data.parse.title : pageTitle;
    return parseCharacterWikiDetailsHtml({
      html,
      sourcePage: parsedPageTitle,
      sourceUrl: characterSourceUrl(parsedPageTitle),
      fetchedAt: new Date().toISOString()
    });
  }

  async function enrichCharacterRowsWithDetails(updateState: (val: Partial<SyncState>) => void) {
    const rows = characters.rows as Array<{ title?: WikiCharacter }>;
    const enrichedRows = [...rows];

    for (const [index, row] of rows.entries()) {
      updateState({ detailProgress: { current: index + 1, total: rows.length } });
      const details = await fetchCharacterDetails(row);

      if (details) {
        enrichedRows[index] = {
          ...row,
          title: {
            ...row.title,
            wiki_details: details
          }
        };
        updateState({ rows: enrichedRows });
      }

      await sleep(150);
    }
  }

  async function resolveImagesForImport(type: RegistryEntity, rows: any[]) {
    const updateState = (val: Partial<SyncState>) => {
      if (type === 'characters') characters = { ...characters, ...val };
      else if (type === 'weapons') weapons = { ...weapons, ...val };
      else summons = { ...summons, ...val };
    };

    const counters = {
      reused: 0,
      synced: 0,
      preserved: 0,
      missing: 0,
      failed: 0,
      total: rows.length
    };

    updateState({
      imageProgress: { ...counters }
    });

    const dbRows = await fetchAuditDbRows<any>(type);
    const dbByName = new Map<string, any>();
    for (const r of dbRows) {
      if (r.name) {
        dbByName.set(r.name.toLowerCase(), r);
      }
    }

    const FRESHNESS_LIMIT_MS = 180 * 24 * 60 * 60 * 1000;
    const lookupQueue: Array<{ index: number; imageCandidate: string }> = [];
    const finalPayload = new Array(rows.length);

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const title = row.title;
      
      let name = '';
      if (type === 'characters') {
        name = buildCharacterDisplayName({
          name: title?.name,
          link: title?.link,
          pageName: title?._pageName,
          series: title?.series,
          styleName: title?.['style name'] ?? title?.style_name
        });
      } else {
        name = normalizeName(title?.name) || '';
      }

      const imageCandidate = title?.image?.trim() || '';
      const dbRow = dbByName.get(name.toLowerCase());

      const isFresh = dbRow &&
                      dbRow.imageFile &&
                      dbRow.imageFile === imageCandidate &&
                      dbRow.imageUrl &&
                      dbRow.imageSyncedAt &&
                      (Date.now() - dbRow.imageSyncedAt < FRESHNESS_LIMIT_MS);

      if (!name) {
        finalPayload[i] = row;
        continue;
      }

      if (isFresh) {
        const cleanRow = { ...row };
        delete (cleanRow as any).image_file;
        delete (cleanRow as any).image_url;
        delete (cleanRow as any).image_synced_at;
        finalPayload[i] = cleanRow;
        
        counters.reused++;
        updateState({ imageProgress: { ...counters } });
      } else if (!imageCandidate) {
        const missingRow = {
          ...row,
          image_file: null,
          image_url: null,
          image_synced_at: Date.now()
        };
        finalPayload[i] = missingRow;

        counters.missing++;
        updateState({ imageProgress: { ...counters } });
      } else {
        lookupQueue.push({ index: i, imageCandidate });
      }
    }

    if (lookupQueue.length === 0) {
      updateState({ imageProgress: null });
      return finalPayload;
    }

    const batches: Array<Array<{ index: number; imageCandidate: string }>> = [];
    for (let i = 0; i < lookupQueue.length; i += 50) {
      batches.push(lookupQueue.slice(i, i + 50));
    }

    let consecutiveFailures = 0;
    let circuitBreakerActive = false;

    async function processBatch(batch: Array<{ index: number; imageCandidate: string }>) {
      if (circuitBreakerActive) {
        for (const item of batch) {
          const cleanRow = { ...rows[item.index] };
          delete (cleanRow as any).image_file;
          delete (cleanRow as any).image_url;
          delete (cleanRow as any).image_synced_at;
          finalPayload[item.index] = cleanRow;
          
          counters.failed++;
        }
        updateState({ imageProgress: { ...counters } });
        return;
      }

      const titlesParam = batch.map(item => `File:${item.imageCandidate}`).join('|');
      let attempt = 0;
      let success = false;
      let data: any = null;

      while (attempt < 3 && !success) {
        try {
          const url = wikiProxyUrl();
          url.searchParams.set('action', 'query');
          url.searchParams.set('prop', 'imageinfo');
          url.searchParams.set('iiprop', 'url');
          url.searchParams.set('titles', titlesParam);
          url.searchParams.set('format', 'json');
          url.searchParams.set('origin', '*');

          const response = await fetch(url.toString());
          if (!response.ok) {
            if (response.status === 429 || (response.status >= 500 && response.status < 600)) {
              attempt++;
              await sleep(600 * Math.pow(2, attempt));
              continue;
            } else {
              break;
            }
          }
          data = await response.json();
          success = true;
        } catch (err) {
          attempt++;
          await sleep(600 * Math.pow(2, attempt));
        }
      }

      if (!success) {
        consecutiveFailures++;
        if (consecutiveFailures >= 5) {
          circuitBreakerActive = true;
          console.warn(`[sync-tool] Circuit breaker triggered after 5 consecutive failures for ${type}`);
        }
        for (const item of batch) {
          const cleanRow = { ...rows[item.index] };
          delete (cleanRow as any).image_file;
          delete (cleanRow as any).image_url;
          delete (cleanRow as any).image_synced_at;
          finalPayload[item.index] = cleanRow;
          
          counters.failed++;
        }
        updateState({ imageProgress: { ...counters } });
        return;
      }

      consecutiveFailures = 0;
      const pages = data?.query?.pages || {};
      const fileMap = new Map<string, any>();
      for (const pageId of Object.keys(pages)) {
        const page = pages[pageId];
        const rawTitle = page.title || '';
        const fileName = rawTitle.startsWith('File:') ? rawTitle.slice(5) : rawTitle;
        fileMap.set(fileName.toLowerCase(), page);
      }

      for (const item of batch) {
        const page = fileMap.get(item.imageCandidate.toLowerCase());
        if (!page || page.missing !== undefined) {
          finalPayload[item.index] = {
            ...rows[item.index],
            image_file: null,
            image_url: null,
            image_synced_at: Date.now()
          };
          counters.missing++;
        } else {
          const rawFileName = page.title.startsWith('File:') ? page.title.slice(5) : page.title;
          const sanitized = rawFileName.replace(/ /g, '_');
          const redirectUrl = `https://gbf.wiki/Special:Redirect/file/${encodeURIComponent(sanitized)}`;
          
          try {
            const rawUrl = page.imageinfo?.[0]?.url || '';
            const parsedRedirect = new URL(redirectUrl);
            const isRedirectValid = parsedRedirect.protocol === 'https:' && 
                                    parsedRedirect.hostname === 'gbf.wiki' && 
                                    parsedRedirect.pathname.startsWith('/Special:Redirect/file/') && 
                                    !parsedRedirect.username && !parsedRedirect.password;
            
            const parsedRaw = new URL(rawUrl);
            const isRawValid = parsedRaw.protocol === 'https:' && 
                               parsedRaw.hostname === 'gbf.wiki' && 
                               (parsedRaw.pathname.startsWith('/images/') || parsedRaw.pathname.startsWith('/Special:Redirect/file/')) && 
                               !parsedRaw.username && !parsedRaw.password;

            if (isRedirectValid && isRawValid) {
              finalPayload[item.index] = {
                ...rows[item.index],
                image_file: rawFileName,
                image_url: redirectUrl,
                image_synced_at: Date.now()
              };
              counters.synced++;
            } else {
              throw new Error('URL host or format invalid');
            }
          } catch {
            const cleanRow = { ...rows[item.index] };
            delete (cleanRow as any).image_file;
            delete (cleanRow as any).image_url;
            delete (cleanRow as any).image_synced_at;
            finalPayload[item.index] = cleanRow;
            
            counters.preserved++;
          }
        }
      }
      updateState({ imageProgress: { ...counters } });
    }

    const limit = 3;
    const activeWorkers: Promise<void>[] = [];
    for (const batch of batches) {
      if (activeWorkers.length >= limit) {
        await Promise.race(activeWorkers);
      }
      const promise = processBatch(batch).then(() => {
        const idx = activeWorkers.indexOf(promise);
        if (idx !== -1) activeWorkers.splice(idx, 1);
      });
      activeWorkers.push(promise);
    }
    await Promise.all(activeWorkers);

    updateState({ imageProgress: null });
    return finalPayload;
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
      const resolvedRows = await resolveImagesForImport(type, state.rows);

      const response = await fetch(`/api/sync/import/${type}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: resolvedRows })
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

  // WikiBatchResult, wikiRowLabel, getCargoTitle are imported from $lib/wiki-audit

  function wikiAuditOpts(type: RegistryEntity): WikiRequestOpts {
    return { endpoint: WIKI_AUDIT_PROXY_ENDPOINT, fields: auditFieldOverride(type, false), sleep };
  }

  async function fetchAuditWikiRows<T>(type: RegistryEntity): Promise<WikiBatchResult<T>> {
    const rows: T[] = [];
    const warnings: AuditWarning[] = [];
    let offset = 0;

    while (true) {
      const batch = await fetchAuditWikiWindow<T>(
        globalThis.fetch,
        type,
        offset,
        WIKI_AUDIT_BATCH_LIMIT,
        wikiAuditOpts(type)
      );
      rows.push(...batch.rows);
      warnings.push(...batch.warnings);

      registryAudit = {
        ...registryAudit,
        progress: {
          ...registryAudit.progress,
          [type]: { ...registryAudit.progress[type], wikiRows: rows.length }
        },
        warnings: [...registryAudit.warnings, ...batch.warnings]
      };

      await sleep(100);

      if (batch.rows.length === 0) break;
      offset += WIKI_AUDIT_BATCH_LIMIT;
    }

    return { rows, warnings };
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
        return 'badge-error badge-outline';
      case 'DUPLICATE_NAME':
        return 'badge-warning badge-outline';
      case 'WRONG_VERSION':
      case 'WRONG_SERIES':
      case 'WRONG_TYPE':
        return 'badge-info badge-outline';
      default:
        return 'badge-neutral badge-outline';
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
      registryAudit = {
        ...registryAudit,
        wiki: { ...registryAudit.wiki, characters: auditWikiCharacters.rows }
      };

      registryAudit = { ...registryAudit, currentEntity: 'weapons' };
      const auditWikiWeapons = await fetchAuditWikiRows<WikiWeapon>('weapons');
      registryAudit = {
        ...registryAudit,
        wiki: { ...registryAudit.wiki, weapons: auditWikiWeapons.rows }
      };

      registryAudit = { ...registryAudit, currentEntity: 'summons' };
      const auditWikiSummons = await fetchAuditWikiRows<WikiSummon>('summons');
      registryAudit = {
        ...registryAudit,
        wiki: { ...registryAudit.wiki, summons: auditWikiSummons.rows }
      };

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
        characters: compareCharacters(auditWikiCharacters.rows, auditDbCharacters),
        weapons: compareWeapons(auditWikiWeapons.rows, auditDbWeapons),
        summons: compareSummons(auditWikiSummons.rows, auditDbSummons)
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

<svelte:head>
	<title>Sync | Mikhagbf</title>
	<meta
		name="description"
		content="Sync GBF Wiki data into your character and weapon registry."
	/>
</svelte:head>

<div class="mx-auto max-w-6xl space-y-8 py-6 px-4 sm:py-8 text-base-content">

  <header class="border-b border-base-200 pb-6">
    <h1 class="text-3xl font-bold tracking-tight">Sync Tool</h1>
    <p class="mt-2 text-base-content/70">Import the shared character, weapon, and summon registry from GBF Wiki so your account has catalog data before you mark ownership or build grids.</p>
  </header>

  <!-- Browser-Side Sync Callout -->
  <section class="card bg-base-100 border border-base-200 shadow-sm overflow-hidden">
    <div class="card-body p-5 gap-3">
      <h2 class="card-title text-base sm:text-lg flex items-center gap-2">
        <svg class="h-5 w-5 text-primary shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
        </svg>
        Why does the Sync use a proxy?
      </h2>
      <p class="text-sm text-base-content/85 leading-relaxed">
        The app fetches GBF Wiki data through a same-origin API proxy, then imports the collected registry rows locally. This avoids browser CORS failures and keeps the wiki requests compatible with production while still letting you review the data before it is imported.
      </p>
      <p class="text-sm text-base-content/75 leading-relaxed">
        Registry sync updates shared catalog metadata. It is designed to preserve user-managed ownership, weapon/summon copy state, and notes when you re-sync.
      </p>
      <div class="alert alert-info bg-info/5 border-info/20 text-xs p-3 flex-col sm:flex-row items-start sm:items-center gap-3">
        <span class="font-bold text-info shrink-0">Ideal Flow:</span>
        <span class="text-base-content/80">
          Click <strong>Fetch from Wiki</strong> (loads catalog into memory through the proxy) &rarr; Click <strong>Import to DB</strong> (saves items into your SQLite registry) &rarr; Run <strong>Registry Audit</strong> (cleans names and detects version updates).
        </span>
      </div>
    </div>
  </section>

  <section class="card border border-base-200 bg-base-100 shadow-sm">
    <div class="card-body gap-3 p-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="card-title text-base sm:text-lg">Start by syncing the GBF Wiki registry</h2>
          <p class="text-sm text-base-content/70">
            This gives the app the character, weapon, and summon catalog it needs before you mark what you own, add copy details, or generate useful exports.
          </p>
        </div>
        <span class="badge badge-info badge-sm">Step 1</span>
      </div>
      <p class="text-sm text-base-content/70">
        Use the actions below to fetch registry rows, import them into your local database, and then run the audit to clean up naming or version differences. Re-running sync should refresh registry metadata without intentionally overwriting your account-managed ownership, copy state, or notes.
      </p>
      <div class="flex flex-wrap gap-2">
        <a href="/" class="btn btn-primary btn-sm min-h-10">Go to Dashboard</a>
        <a href="/roster/characters" class="btn btn-outline btn-sm min-h-10">Browse Characters</a>
        <a href="/export" class="btn btn-outline btn-sm min-h-10">Open Export</a>
      </div>
    </div>
  </section>

  <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
    <!-- Characters Section -->
    <section class="card bg-base-100 border border-base-200 shadow-sm">
      <div class="card-body p-0">
        <div class="px-6 py-4 border-b border-base-200 bg-base-200/50">
          <h2 class="font-semibold">Characters</h2>
        </div>
        <div class="flex flex-1 flex-col space-y-4 p-4 sm:p-6">
          <div class="flex-1">
            {#if characters.state === 'idle'}
              <p class="text-sm text-base-content/70">Ready to collect character data.</p>
            {:else if characters.state === 'fetching'}
              <div class="space-y-2">
                <div class="flex justify-between text-xs font-medium text-base-content/60">
                  <span>{characters.detailProgress ? 'Fetching wiki details...' : 'Fetching data...'}</span>
                  <span>Offset: {characters.offset}</span>
                </div>
                <progress class="progress progress-primary w-full"></progress>
                {#if characters.detailProgress}
                  <p class="text-xs text-base-content/60">
                    Detailed payloads: {characters.detailProgress.current} / {characters.detailProgress.total}
                  </p>
                {:else}
                  <p class="text-xs text-base-content/60">{characters.rows.length} rows collected</p>
                {/if}
              </div>
            {:else if characters.state === 'fetched'}
              <div class="alert alert-success shadow-sm p-3">
                <span class="text-sm font-medium">Ready: {characters.rows.length} rows collected</span>
              </div>
            {:else if characters.state === 'importing'}
              <div class="space-y-2">
                <p class="text-sm text-primary font-medium animate-pulse">
                  {#if characters.imageProgress}
                    Resolving images: {characters.imageProgress.reused + characters.imageProgress.synced + characters.imageProgress.preserved + characters.imageProgress.missing + characters.imageProgress.failed} / {characters.imageProgress.total}
                  {:else}
                    Importing to database...
                  {/if}
                </p>
                <progress class="progress progress-primary w-full" value={characters.imageProgress ? (characters.imageProgress.reused + characters.imageProgress.synced + characters.imageProgress.preserved + characters.imageProgress.missing + characters.imageProgress.failed) : undefined} max={characters.imageProgress ? characters.imageProgress.total : undefined}></progress>
                {#if characters.imageProgress}
                  <div class="text-[10px] grid grid-cols-2 gap-x-2 gap-y-0.5 text-base-content/70 mt-1">
                    <span>Reused: {characters.imageProgress.reused}</span>
                    <span>Resolved: {characters.imageProgress.synced}</span>
                    <span>Preserved: {characters.imageProgress.preserved}</span>
                    <span>Missing: {characters.imageProgress.missing}</span>
                    <span class="col-span-2 text-error">Failed: {characters.imageProgress.failed}</span>
                  </div>
                {/if}
              </div>
            {:else if characters.state === 'done'}
              <div class="alert alert-info shadow-sm p-3 flex-col items-start gap-1">
                <span class="text-sm font-bold">Import Complete</span>
                <div class="text-xs grid grid-cols-3 gap-1 w-full">
                  <span>+{characters.result?.inserted} new</span>
                  <span>~{characters.result?.updated} upd</span>
                  <span class="text-error">!{characters.result?.failed} fail</span>
                </div>
              </div>
            {:else if characters.state === 'error'}
              <div class="alert alert-error shadow-sm p-3">
                <span class="text-sm font-medium">{characters.error}</span>
              </div>
            {/if}
          </div>

          <div class="mt-auto space-y-2 pt-4">
            <div class="mb-4 space-y-2 rounded-lg border border-base-200 bg-base-200/50 p-3">
              <span class="block text-[10px] font-bold uppercase tracking-wider text-base-content/60">Debug: Field Selection</span>
              <div class="flex flex-col gap-1.5">
                {#each TEST_FIELD_LISTS as fieldSet, i (fieldSet)}
                  <button 
                    onclick={() => activeTestFieldIndex = i}
                    class="btn btn-xs justify-start font-mono text-[10px] h-auto py-1 break-all {activeTestFieldIndex === i ? 'btn-primary' : 'btn-outline'}"
                  >
                    {fieldSet}
                  </button>
                {/each}
              </div>
            </div>

            <label class="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-base-200 bg-base-100 p-3 text-xs leading-relaxed">
              <input
                type="checkbox"
                class="checkbox checkbox-primary checkbox-sm mt-0.5"
                bind:checked={includeCharacterDetails}
                disabled={['fetching', 'importing'].includes(characters.state)}
              />
              <span>
                Include detailed character wiki payloads. Browser fetches each character page through the wiki API and stores parsed stats, charge attack, skills, and support skills as JSON.
              </span>
            </label>

            <button 
              onclick={() => fetchFromWiki('characters')}
              disabled={['fetching', 'importing'].includes(characters.state)}
              class="btn btn-neutral w-full"
            >
              {characters.state === 'idle' ? 'Fetch from Wiki' : 'Refetch'}
            </button>
            <button 
              onclick={() => importToDb('characters')}
              disabled={characters.state !== 'fetched'}
              class="btn btn-primary w-full"
            >
              Import to DB
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- Weapons Section -->
    <section class="card bg-base-100 border border-base-200 shadow-sm">
      <div class="card-body p-0">
        <div class="px-6 py-4 border-b border-base-200 bg-base-200/50">
          <h2 class="font-semibold">Weapons</h2>
        </div>
        <div class="flex flex-1 flex-col space-y-4 p-4 sm:p-6">
          <div class="flex-1">
            {#if weapons.state === 'idle'}
              <p class="text-sm text-base-content/70">Ready to collect weapon data.</p>
            {:else if weapons.state === 'fetching'}
              <div class="space-y-2">
                <div class="flex justify-between text-xs font-medium text-base-content/60">
                  <span>Fetching data...</span>
                  <span>Offset: {weapons.offset}</span>
                </div>
                <progress class="progress progress-primary w-full"></progress>
                <p class="text-xs text-base-content/60">{weapons.rows.length} rows collected</p>
              </div>
            {:else if weapons.state === 'fetched'}
              <div class="alert alert-success shadow-sm p-3">
                <span class="text-sm font-medium">Ready: {weapons.rows.length} rows collected</span>
              </div>
            {:else if weapons.state === 'importing'}
              <div class="space-y-2">
                <p class="text-sm text-primary font-medium animate-pulse">
                  {#if weapons.imageProgress}
                    Resolving images: {weapons.imageProgress.reused + weapons.imageProgress.synced + weapons.imageProgress.preserved + weapons.imageProgress.missing + weapons.imageProgress.failed} / {weapons.imageProgress.total}
                  {:else}
                    Importing to database...
                  {/if}
                </p>
                <progress class="progress progress-primary w-full" value={weapons.imageProgress ? (weapons.imageProgress.reused + weapons.imageProgress.synced + weapons.imageProgress.preserved + weapons.imageProgress.missing + weapons.imageProgress.failed) : undefined} max={weapons.imageProgress ? weapons.imageProgress.total : undefined}></progress>
                {#if weapons.imageProgress}
                  <div class="text-[10px] grid grid-cols-2 gap-x-2 gap-y-0.5 text-base-content/70 mt-1">
                    <span>Reused: {weapons.imageProgress.reused}</span>
                    <span>Resolved: {weapons.imageProgress.synced}</span>
                    <span>Preserved: {weapons.imageProgress.preserved}</span>
                    <span>Missing: {weapons.imageProgress.missing}</span>
                    <span class="col-span-2 text-error">Failed: {weapons.imageProgress.failed}</span>
                  </div>
                {/if}
              </div>
            {:else if weapons.state === 'done'}
              <div class="alert alert-info shadow-sm p-3 flex-col items-start gap-1">
                <span class="text-sm font-bold">Import Complete</span>
                <div class="text-xs grid grid-cols-3 gap-1 w-full">
                  <span>+{weapons.result?.inserted} new</span>
                  <span>~{weapons.result?.updated} upd</span>
                  <span class="text-error">!{weapons.result?.failed} fail</span>
                </div>
              </div>
            {:else if weapons.state === 'error'}
              <div class="alert alert-error shadow-sm p-3">
                <span class="text-sm font-medium">{weapons.error}</span>
              </div>
            {/if}
          </div>

          <div class="space-y-2 pt-4">
            <button 
              onclick={() => fetchFromWiki('weapons')}
              disabled={['fetching', 'importing'].includes(weapons.state)}
              class="btn btn-neutral w-full"
            >
              {weapons.state === 'idle' ? 'Fetch from Wiki' : 'Refetch'}
            </button>
            <button 
              onclick={() => importToDb('weapons')}
              disabled={weapons.state !== 'fetched'}
              class="btn btn-primary w-full"
            >
              Import to DB
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- Summons Section -->
    <section class="card bg-base-100 border border-base-200 shadow-sm">
      <div class="card-body p-0">
        <div class="px-6 py-4 border-b border-base-200 bg-base-200/50">
          <h2 class="font-semibold">Summons</h2>
        </div>
        <div class="flex flex-1 flex-col space-y-4 p-4 sm:p-6">
          <div class="flex-1">
            {#if summons.state === 'idle'}
              <p class="text-sm text-base-content/70">Ready to collect summon data.</p>
            {:else if summons.state === 'fetching'}
              <div class="space-y-2">
                <div class="flex justify-between text-xs font-medium text-base-content/60">
                  <span>Fetching data...</span>
                  <span>Offset: {summons.offset}</span>
                </div>
                <progress class="progress progress-primary w-full"></progress>
                <p class="text-xs text-base-content/60">{summons.rows.length} rows collected</p>
              </div>
            {:else if summons.state === 'fetched'}
              <div class="alert alert-success shadow-sm p-3">
                <span class="text-sm font-medium">Ready: {summons.rows.length} rows collected</span>
              </div>
            {:else if summons.state === 'importing'}
              <div class="space-y-2">
                <p class="text-sm text-primary font-medium animate-pulse">
                  {#if summons.imageProgress}
                    Resolving images: {summons.imageProgress.reused + summons.imageProgress.synced + summons.imageProgress.preserved + summons.imageProgress.missing + summons.imageProgress.failed} / {summons.imageProgress.total}
                  {:else}
                    Importing to database...
                  {/if}
                </p>
                <progress class="progress progress-primary w-full" value={summons.imageProgress ? (summons.imageProgress.reused + summons.imageProgress.synced + summons.imageProgress.preserved + summons.imageProgress.missing + summons.imageProgress.failed) : undefined} max={summons.imageProgress ? summons.imageProgress.total : undefined}></progress>
                {#if summons.imageProgress}
                  <div class="text-[10px] grid grid-cols-2 gap-x-2 gap-y-0.5 text-base-content/70 mt-1">
                    <span>Reused: {summons.imageProgress.reused}</span>
                    <span>Resolved: {summons.imageProgress.synced}</span>
                    <span>Preserved: {summons.imageProgress.preserved}</span>
                    <span>Missing: {summons.imageProgress.missing}</span>
                    <span class="col-span-2 text-error">Failed: {summons.imageProgress.failed}</span>
                  </div>
                {/if}
              </div>
            {:else if summons.state === 'done'}
              <div class="alert alert-info shadow-sm p-3 flex-col items-start gap-1">
                <span class="text-sm font-bold">Import Complete</span>
                <div class="text-xs grid grid-cols-3 gap-1 w-full">
                  <span>+{summons.result?.inserted} new</span>
                  <span>~{summons.result?.updated} upd</span>
                  <span class="text-error">!{summons.result?.failed} fail</span>
                </div>
              </div>
            {:else if summons.state === 'error'}
              <div class="alert alert-error shadow-sm p-3">
                <span class="text-sm font-medium">{summons.error}</span>
              </div>
            {/if}
          </div>

          <div class="space-y-2 pt-4">
            <button 
              onclick={() => fetchFromWiki('summons')}
              disabled={['fetching', 'importing'].includes(summons.state)}
              class="btn btn-neutral w-full"
            >
              {summons.state === 'idle' ? 'Fetch from Wiki' : 'Refetch'}
            </button>
            <button 
              onclick={() => importToDb('summons')}
              disabled={summons.state !== 'fetched'}
              class="btn btn-primary w-full"
            >
              Import to DB
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>

  <section class="card bg-base-100 border border-base-200 shadow-sm">
    <div class="flex flex-col gap-4 border-b border-base-200 bg-base-200/50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 class="text-lg font-semibold text-base-content">Registry Audit</h2>
        <p class="mt-1 text-sm text-base-content/70">Review wiki and local registry differences before applying any changes.</p>
      </div>
      <button
        onclick={() => runRegistryAudit()}
        disabled={!['idle', 'results'].includes(registryAudit.phase)}
        class="btn btn-neutral"
      >
        Run Audit
      </button>
    </div>

    <div class="space-y-6 p-4 sm:p-6">
      {#if registryAudit.error}
        <div class="alert alert-error p-3 text-sm font-medium">
          {registryAudit.error}
        </div>
      {/if}

      {#if registryAudit.warnings.length > 0}
        {@const visibleWarnings = registryAudit.warnings.slice(0, 4)}
        <div class="alert alert-warning items-start gap-3 p-4">
          <div class="space-y-2">
            <p class="font-semibold">Partial wiki results were loaded.</p>
            <p class="text-sm text-base-content/80">
              Some wiki requests failed, so the audit continued with the rows it could fetch.
            </p>
            <ul class="space-y-1 text-xs text-base-content/70">
              {#each visibleWarnings as warning, index (warning.entity + warning.endpoint + warning.message + index)}
                <li class="space-y-1">
                  <div class="font-medium text-base-content">
                    {warning.entity} / {warning.endpoint}
                  </div>
                  <div>{warning.message}</div>
                  <div>Failed titles: {warning.titles.join(', ')}</div>
                </li>
              {/each}
            </ul>
            {#if registryAudit.warnings.length > visibleWarnings.length}
              <p class="text-xs text-base-content/60">
                +{registryAudit.warnings.length - visibleWarnings.length} more failure(s)
              </p>
            {/if}
          </div>
        </div>
      {/if}

      {#if ['fetching-wiki', 'fetching-db', 'comparing', 'applying'].includes(registryAudit.phase)}
        <div class="space-y-4 rounded-lg border border-base-200 bg-base-200/50 p-4">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p class="text-sm font-medium text-base-content">
              {#if registryAudit.phase === 'applying' && registryAudit.applyProgress}
                Applying fix {registryAudit.applyProgress.current} of {registryAudit.applyProgress.total}...
              {:else}
                {auditPhaseLabel()}
              {/if}
            </p>
            <p class="text-xs text-base-content/60">
              {registryAudit.phase === 'applying' ? 'Database updates in progress' : 'Read-only scan in progress'}
            </p>
          </div>
          <progress class="progress progress-primary w-full"></progress>
          <div class="grid gap-3 text-xs text-base-content/70 sm:grid-cols-3">
            {#each AUDIT_PANELS as panel (panel.entity)}
              <div class="card bg-base-100 border border-base-200 p-3">
                <p class="font-semibold text-base-content">{panel.label}</p>
                <p class="mt-1">Wiki: {registryAudit.progress[panel.entity].wikiRows}</p>
                <p>DB: {registryAudit.progress[panel.entity].dbRows}</p>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      {#if registryAudit.applySummary}
        <div class="alert alert-info p-3 text-sm font-medium">
          {registryAudit.applySummary.applied} applied, {registryAudit.applySummary.failed} failed
        </div>
      {/if}

      {#if registryAudit.phase === 'results'}
        <div class="space-y-4">
          {#each AUDIT_PANELS as panel (panel.entity)}
            {@const issueCount = auditEntityIssueCount(panel.entity)}
            <details class="collapse collapse-arrow border border-base-200 bg-base-100" open={issueCount > 0}>
              <summary class="collapse-title flex cursor-pointer items-center justify-between gap-4 px-4 py-3 min-h-0">
                <span class="font-semibold text-base-content">{panel.label}</span>
                {#if issueCount > 0}
                  <span class="badge badge-error badge-outline font-semibold">
                    {issueCount} issues found
                  </span>
                {:else}
                  <span class="badge badge-success badge-outline font-semibold">
                    Clean
                  </span>
                {/if}
              </summary>

              <div class="collapse-content space-y-4 p-4">
                {#each panel.issueTypes as issueType (issueType)}
                  {@const typeCount = auditIssueCountByType(panel.entity, issueType)}
                  {#if typeCount > 0}
                    <div class="rounded-lg border border-base-200">
                      <div class="flex flex-col gap-3 border-b border-base-200 bg-base-200/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div class="flex items-center gap-2">
                          <span class={`badge ${auditIssueBadgeClass(issueType)}`}>
                            {issueType}
                          </span>
                          <span class="text-sm font-medium text-base-content/70">{typeCount}</span>
                        </div>
                        <div class="flex items-center gap-3 text-sm">
                          <label class="inline-flex items-center gap-2 text-base-content/70 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isAuditCategorySelected(panel.entity, issueType)}
                              onchange={(event) =>
                                setAuditCategorySelection(panel.entity, issueType, event.currentTarget.checked)}
                              class="checkbox checkbox-sm"
                            />
                            Select all
                          </label>
                          <button
                            type="button"
                            onclick={() => setAuditCategorySelection(panel.entity, issueType, false)}
                            class="btn btn-ghost btn-xs font-medium"
                          >
                            Deselect all
                          </button>
                        </div>
                      </div>

                      <div class="divide-y divide-base-200/50">
                        {#each auditIssuesByType(panel.entity, issueType) as issue (issue.id)}
                          <label class="grid cursor-pointer gap-3 px-4 py-3 sm:grid-cols-[auto_1fr] sm:items-start hover:bg-base-200/20">
                            <input
                              type="checkbox"
                              checked={issue.selected}
                              onchange={(event) => updateAuditIssueSelection(issue.id, event.currentTarget.checked)}
                              class="checkbox checkbox-sm mt-1"
                            />
                            <span class="min-w-0 space-y-1">
                              <span class="flex flex-wrap items-center gap-2">
                                <span class={`badge ${auditIssueBadgeClass(issue.type)}`}>
                                  {issue.type}
                                </span>
                                {#if issue.targetId}
                                  <span class="text-xs font-medium text-base-content/60">DB #{issue.targetId}</span>
                                {/if}
                              </span>
                              <span class="block text-sm text-base-content/80">
                                <span class="font-medium text-base-content">{issue.wikiValue}</span>
                                <span class="px-2 text-base-content/50">-&gt;</span>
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

        <div class="flex flex-col gap-3 border-t border-base-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-sm text-base-content/60">{selectedAuditIssueCount()} fixes selected</p>
          <button
            type="button"
            onclick={applySelectedFixes}
            disabled={selectedAuditIssueCount() === 0}
            class="btn btn-primary"
          >
            Apply Selected Fixes
          </button>
        </div>
      {/if}
    </div>
  </section>
</div>
