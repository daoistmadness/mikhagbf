<script lang="ts">
  import { onMount } from 'svelte';

  type EntityState = 'idle' | 'fetching' | 'fetched' | 'importing' | 'done' | 'error';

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

  type ImportResult = {
    inserted: number;
    updated: number;
    failed: number;
  };

  let characters: SyncState = createInitialState();
  let weapons: SyncState = createInitialState();
  let summons: SyncState = createInitialState();

  function createInitialState(): SyncState {
    return {
      state: 'idle',
      offset: 0,
      rows: [],
      error: null,
      result: null
    };
  }

  const CONFIG = {
    characters: {
      tables: 'characters',
      fields: 'id,name,element,rarity,series,style_name',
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

  async function fetchFromWiki(type: keyof typeof CONFIG) {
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
        url.searchParams.set('where', where);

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

        const data = await response.json() as CargoQueryResponse;
        const pageRows = data.cargoquery || [];

        if (pageRows.length === 0) {
          break;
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

  async function importToDb(type: keyof typeof CONFIG) {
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

        <div class="space-y-2 pt-4">
          <button 
            on:click={() => fetchFromWiki('characters')}
            disabled={['fetching', 'importing'].includes(characters.state)}
          class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {characters.state === 'idle' ? 'Fetch from Wiki' : 'Refetch'}
          </button>
          <button 
            on:click={() => importToDb('characters')}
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
            on:click={() => fetchFromWiki('weapons')}
            disabled={['fetching', 'importing'].includes(weapons.state)}
          class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {weapons.state === 'idle' ? 'Fetch from Wiki' : 'Refetch'}
          </button>
          <button 
            on:click={() => importToDb('weapons')}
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
            on:click={() => fetchFromWiki('summons')}
            disabled={['fetching', 'importing'].includes(summons.state)}
          class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {summons.state === 'idle' ? 'Fetch from Wiki' : 'Refetch'}
          </button>
          <button 
            on:click={() => importToDb('summons')}
            disabled={summons.state !== 'fetched'}
          class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Import to DB
          </button>
        </div>
      </div>
    </section>
  </div>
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
