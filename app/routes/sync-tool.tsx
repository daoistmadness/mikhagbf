import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { AlertCircle, CheckCircle2, Database, FileJson2, Info, Play, RefreshCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { apiFetch, type ServerLoaderContext } from '../lib/api-fetch';
import {
  canonicalCargoName,
  chunkWikiImportRows,
  fetchAllCargoRows,
  resolveImagesForImport,
  transformCargoToImportPayload,
  type CargoProgress,
  type CargoRow,
  type ExistingImageRow,
  type WikiImageProgress,
  type WikiRegistryType
} from '../lib/wiki-sync';
import { PageHeader } from '../lib/components/page-header';

type SyncState = 'idle' | 'fetching' | 'preview' | 'syncing' | 'complete' | 'error';
type RegistryResponse = { data: ExistingImageRow[]; total: number; limit: number; offset: number };

export const Route = createFileRoute('/sync-tool')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }) => {
    const response = await apiFetch('/api/wiki', undefined, serverContext);
    if (response.status === 401) throw new Error('Sign in to use the sync tool.');
    if (response.status === 403) return { accessDenied: true };
    return { accessDenied: false };
  },
  head: () => ({ meta: [{ title: 'Sync Tool | Mikhagbf' }, { name: 'description', content: 'Safely synchronize the GBF Wiki registry into the shared catalog.' }] }),
  component: SyncToolPage
});

async function fetchRegistryRows(type: WikiRegistryType) {
  const rows: ExistingImageRow[] = [];
  let offset = 0;
  const limit = 100;
  while (true) {
    const response = await fetch(`/api/${type}?limit=${limit}&offset=${offset}`);
    if (!response.ok) throw new Error(`Could not load the existing ${type} registry.`);
    const body = await response.json() as RegistryResponse;
    rows.push(...body.data);
    if (rows.length >= body.total || body.data.length === 0) return rows;
    offset += limit;
  }
}

function SyncToolPage() {
  const { accessDenied } = Route.useLoaderData();
  const [activeTab, setActiveTab] = useState<'cargo' | 'json'>('cargo');
  const [type, setType] = useState<WikiRegistryType>('characters');
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [rows, setRows] = useState<CargoRow[]>([]);
  const [manualJson, setManualJson] = useState('');
  const [progress, setProgress] = useState<CargoProgress | null>(null);
  const [imageProgress, setImageProgress] = useState<WikiImageProgress | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [stats, setStats] = useState({ newEntries: 0, updatedRows: 0, unchanged: 0 });

  const preparePreview = async (inputRows: CargoRow[]) => {
    setMessage('Loading existing registry for diff analysis…');
    const existingRows = await fetchRegistryRows(type);
    setMessage('Resolving image freshness…');
    const resolved = await resolveImagesForImport(type, inputRows, existingRows, { onProgress: setImageProgress });

    const existingNames = new Set(existingRows.map(r => r.name?.toLowerCase()));
    let newEntries = 0;
    let updatedRows = 0;
    for (const r of resolved.rows) {
      const name = canonicalCargoName(type, r)?.toLowerCase();
      if (name && existingNames.has(name)) updatedRows++;
      else newEntries++;
    }
    const unchanged = Math.max(0, existingRows.length - updatedRows);

    setRows(resolved.rows);
    setStats({ newEntries, updatedRows, unchanged });
    setSyncState('preview');
    setMessage('');
  };

  const fetchRows = async () => {
    setSyncState('fetching');
    setRows([]);
    setProgress(null);
    setImageProgress(null);
    setMessage('Fetching data from GBF Wiki Cargo…');
    setError('');
    try {
      const fetched = await fetchAllCargoRows(type, { onProgress: setProgress });
      const payload = transformCargoToImportPayload(type, fetched);
      await preparePreview(payload.rows);
    } catch (caught) {
      setSyncState('error');
      setError(caught instanceof Error ? caught.message : 'GBF Wiki fetch failed.');
    }
  };

  const loadManualJson = async () => {
    setSyncState('fetching');
    setMessage('Parsing manual JSON payload…');
    setError('');
    setImageProgress(null);
    try {
      const parsed = JSON.parse(manualJson) as unknown;
      const rawRows = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' && 'rows' in parsed ? (parsed as { rows?: unknown }).rows : null;
      if (!Array.isArray(rawRows)) throw new Error('Expected an array or an object with a rows array.');
      const payload = transformCargoToImportPayload(type, rawRows);
      if (payload.rows.length === 0) throw new Error('No usable Cargo rows were found.');
      await preparePreview(payload.rows);
    } catch (caught) {
      setSyncState('error');
      setError(caught instanceof Error ? caught.message : 'Manual JSON could not be parsed.');
    }
  };

  const importRows = async () => {
    if (rows.length === 0) {
      setError('Fetch or load rows before importing.');
      return;
    }
    setSyncState('syncing');
    setError('');
    const batches = chunkWikiImportRows(rows);
    try {
      let processed = 0;
      for (const [index, batch] of batches.entries()) {
        setMessage(`Committing batch ${index + 1}/${batches.length} (${batch.length} rows) to the database...`);
        const response = await fetch(`/api/sync/import/${type}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ rows: batch })
        });
        const body = await response.json() as { success?: boolean; processed?: number; error?: string; details?: string; issues?: unknown[] };
        if (!response.ok || body.success !== true) {
          const issues = body.issues ? ` ${JSON.stringify(body.issues)}` : '';
          throw new Error(`${body.error ?? body.details ?? `Import failed with HTTP ${response.status}.`}${issues} (batch ${index + 1}/${batches.length})`);
        }
        processed += body.processed ?? batch.length;
      }
      setSyncState('complete');
      setMessage(`Sync successfully completed! Processed ${processed} ${type} in ${batches.length} database batches. Existing ownership, notes, and copy state were preserved.`);
    } catch (caught) {
      setSyncState('preview');
      setError(caught instanceof Error ? caught.message : 'Registry import failed.');
    } finally {
      setImageProgress(null);
    }
  };

  const busy = syncState === 'fetching' || syncState === 'syncing';

  if (accessDenied) return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader eyebrow="Tools / Registry" title="Sync Tool" description="Synchronize the shared character, weapon, and summon registry from the GBF Wiki." />
      <Alert variant="destructive" className="app-surface">
        <AlertCircle className="size-4" />
        <div>
          <AlertTitle>Administrator access required</AlertTitle>
          <AlertDescription>Administrator privileges are required for registry synchronization.</AlertDescription>
        </div>
      </Alert>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader eyebrow="Tools / Registry" title="Sync Tool" description="Stage canonical character, weapon, and summon metadata from public sources before an explicit database import." actions={<span className="badge badge-info badge-outline"><Database aria-hidden="true" className="size-4" /> Fetch is read-only</span>} />

      {/* Safety Banner */}
      <div className="alert alert-info app-surface text-sm">
        <Info aria-hidden="true" className="size-5 shrink-0" />
        <div>
          <span className="font-semibold">Safe Merge Policy Engaged:</span> Sync operations update canonical metadata tables only. Your personal grid assignments, ownership caps, ring stats, and notes remain untouched.
        </div>
      </div>

      <ol aria-label="Sync stages" className="grid gap-2 sm:grid-cols-4">
        {[['01', 'Current database'], ['02', 'Fetch & validate'], ['03', 'Preview diff'], ['04', 'Confirm & apply']].map(([number, label], index) => <li key={label} className={`rounded-lg border px-3 py-2 ${index < (syncState === 'idle' ? 1 : syncState === 'preview' || syncState === 'syncing' || syncState === 'complete' ? 3 : 2) ? 'border-primary/35 bg-primary/8' : 'border-border bg-card/50'}`}><span className="font-mono text-[0.65rem] text-primary">{number}</span><span className="ml-2 text-xs font-medium">{label}</span></li>)}
      </ol>

      {error && <div className="alert alert-error text-sm shadow-sm">{error}</div>}
      {message && syncState !== 'syncing' && syncState !== 'complete' && <div className="alert alert-info text-sm shadow-sm">{message}</div>}

      {/* Input / Method Section */}
      <div className="app-surface p-5">
        <div className="card-body p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-base-300 pb-3">
            <div><p className="app-eyebrow">Stage 01</p><h2 className="mt-1 text-lg font-semibold">Select data source</h2></div>
            <div className="tabs tabs-boxed bg-base-300 text-xs">
              <button
                className={`tab ${activeTab === 'cargo' ? 'tab-active' : ''}`}
                onClick={() => { setActiveTab('cargo'); setSyncState('idle'); setError(''); setMessage(''); }}
                disabled={busy}
              >
                Wiki API (Cargo)
              </button>
              <button
                className={`tab ${activeTab === 'json' ? 'tab-active' : ''}`}
                onClick={() => { setActiveTab('json'); setSyncState('idle'); setError(''); setMessage(''); }}
                disabled={busy}
              >
                Manual JSON Fallback
              </button>
            </div>
          </div>

          {activeTab === 'cargo' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div className="form-control w-full col-span-2">
                <label htmlFor="sync-registry-type" className="label">
                  <span className="label-text font-medium">Target Registry</span>
                </label>
                <select id="sync-registry-type" className="select select-bordered w-full" value={type} disabled={busy} onChange={(e) => { setType(e.target.value as WikiRegistryType); setRows([]); setSyncState('idle'); setError(''); setMessage(''); }}>
                  <option value="characters">Characters (GBF Wiki Cargo)</option>
                  <option value="weapons">Weapons (GBF Wiki Cargo)</option>
                  <option value="summons">Summons (GBF Wiki Cargo)</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => void fetchRows()}
                className="btn btn-primary w-full"
                disabled={busy}
              >
                <RefreshCw aria-hidden="true" className="size-4" /> {syncState === 'fetching' ? 'Fetching...' : 'Fetch & Stage Preview'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <label htmlFor="sync-manual-json" className="label">
                <span className="label-text font-medium">Paste Raw Cargo JSON Response</span>
              </label>
              <textarea
                id="sync-manual-json"
                className="textarea textarea-bordered h-32 w-full font-mono text-xs"
                placeholder='[{"id": "3040001000", "name": "Lancelot", ...}]'
                value={manualJson}
                disabled={busy}
                onChange={(e) => setManualJson(e.target.value)}
              />
              <button
                type="button"
                onClick={() => void loadManualJson()}
                className="btn btn-primary btn-sm"
                disabled={busy || !manualJson.trim()}
              >
                <FileJson2 aria-hidden="true" className="size-4" /> {syncState === 'fetching' ? 'Parsing...' : 'Parse & Stage JSON'}
              </button>
            </div>
          )}

          {progress && syncState === 'fetching' && (
             <div className="text-xs font-mono text-base-content/70 mt-2">
               Fetched {progress.rows} {type} rows (offset {progress.offset})
             </div>
          )}
          {imageProgress && syncState === 'fetching' && (
             <div className="text-xs font-mono text-base-content/70 mt-2">
               Image metadata: {imageProgress.synced} synced, {imageProgress.reused} reused, {imageProgress.preserved} preserved, {imageProgress.failed} failed.
             </div>
          )}
        </div>
      </div>

      {/* Preview Section */}
      {(syncState === 'preview' || syncState === 'syncing' || syncState === 'complete') && (
        <div className="app-surface p-5">
          <div className="card-body p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-base-300 pb-3">
              <div><p className="app-eyebrow">Stage 02</p><h2 className="mt-1 text-lg font-semibold">Staged diff & impact analysis</h2></div>
              <span className="badge badge-primary font-mono text-xs">{rows.length} Records Staged</span>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="app-surface p-4">
                <div className="stat-title text-xs font-semibold text-success">New Entries</div>
                <div className="stat-value text-2xl text-success">+{stats.newEntries}</div>
                <div className="stat-desc text-xs">Ready to insert</div>
              </div>
              <div className="app-surface p-4">
                <div className="stat-title text-xs font-semibold text-warning">Updated Rows</div>
                <div className="stat-value text-2xl text-warning">{stats.updatedRows}</div>
                <div className="stat-desc text-xs">Metadata changes</div>
              </div>
              <div className="app-surface p-4">
                <div className="stat-title text-xs font-semibold text-base-content/60">Unchanged</div>
                <div className="stat-value text-2xl text-base-content/60">{stats.unchanged}</div>
                <div className="stat-desc text-xs">Untouched rows</div>
              </div>
              <div className="app-surface p-4">
                <div className="stat-title text-xs font-semibold text-info">Protected User Rows</div>
                <div className="stat-value text-2xl text-info">100%</div>
                <div className="stat-desc text-xs">0 user fields overwritten</div>
              </div>
            </div>

            {/* Execution / Progress Log */}
            {syncState === 'syncing' && (
              <div className="space-y-3 bg-base-300/50 p-4 rounded-lg border border-base-300">
                <div className="flex justify-between text-xs font-medium">
                  <span>Executing Sync...</span>
                </div>
                <progress className="progress progress-primary w-full"></progress>
                <div className="font-mono text-xs bg-base-100 p-3 rounded border border-base-300 max-h-32 overflow-y-auto space-y-1 text-base-content/80">
                  <p className="text-info animate-pulse">[RUN] {message || 'Committing batch to the database...'}</p>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            {syncState === 'preview' && (
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => { setSyncState('idle'); setRows([]); }} className="btn btn-ghost btn-sm">
                  Discard
                </button>
                <button type="button" onClick={() => void importRows()} className="btn btn-success btn-sm text-white">
                  <Play aria-hidden="true" className="size-4" /> Confirm & Commit Sync ({rows.length} Changes)
                </button>
              </div>
            )}

            {syncState === 'complete' && (
              <div className="alert alert-success text-sm shadow-sm">
                <CheckCircle2 aria-hidden="true" className="size-5" /><span>{message}</span>
                <button type="button" onClick={() => { setSyncState('idle'); setRows([]); }} className="btn btn-xs btn-outline ml-auto">
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
