import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { AlertCircle, CheckCircle2, Database, FileJson2, Info, Play, RefreshCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  canonicalizeRegistryRecords,
  computeRegistryContentChecksum,
  computeRegistryPublicationId,
  normalizeRegistryRows
} from '../lib/registry-normalization';
import {
  buildCargoQueryParams,
  canonicalCargoName,
  fetchAllCargoRows,
  resolveImagesForImport,
  transformCargoToImportPayload,
  WIKI_ENDPOINT,
  WIKI_MAX_PAGE_LIMIT,
  type CargoProgress,
  type CargoRow,
  type ExistingImageRow,
  type WikiImageProgress,
  type WikiRegistryType
} from '../lib/wiki-sync';
import { REGISTRY_SYNC_SCHEMA_VERSION } from '../lib/validation/wiki-sync';
import { PageHeader } from '../lib/components/page-header';
import { loadSyncToolPageData } from '../lib/ssr-loader.functions';

type SyncState = 'idle' | 'fetching' | 'preview' | 'syncing' | 'complete' | 'error';
type RegistryResponse = { data: ExistingImageRow[]; total: number; limit: number; offset: number };
type ImportProgress = { processed: number; total: number };
type RegistrySyncBaseline = { revision: number; targetOrigin: string };

export const Route = createFileRoute('/sync-tool')({
  loader: () => loadSyncToolPageData(),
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
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [stats, setStats] = useState({ newEntries: 0, updatedRows: 0, unchanged: 0 });
  const [syncBaseline, setSyncBaseline] = useState<RegistrySyncBaseline | null>(null);

  const preparePreview = async (inputRows: CargoRow[]) => {
    const statusResponse = await fetch(`/api/sync/import/${type}`);
    if (!statusResponse.ok) throw new Error('Could not load the registry revision before previewing.');
    const status = await statusResponse.json() as { revision?: number; target?: { origin?: string } };
    if (!Number.isSafeInteger(status.revision) || status.revision! < 0 || !status.target?.origin) {
      throw new Error('The registry revision response was invalid.');
    }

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
    setSyncBaseline({ revision: status.revision!, targetOrigin: status.target.origin });
    setStats({ newEntries, updatedRows, unchanged });
    setImageProgress(resolved.progress);
    setSyncState('preview');
    setMessage('');
  };

  const fetchRows = async () => {
    setSyncState('fetching');
    setRows([]);
    setSyncBaseline(null);
    setProgress(null);
    setImageProgress(null);
    setImportProgress(null);
    setMessage('Fetching data from GBF Wiki Cargo…');
    setError('');
    try {
      const fetched = await fetchAllCargoRows(type, { onProgress: setProgress });
      const payload = transformCargoToImportPayload(type, fetched);
      await preparePreview(payload.rows);
    } catch (caught) {
      setSyncState('error');
      setMessage('');
      setError(caught instanceof Error ? caught.message : 'GBF Wiki fetch failed.');
    }
  };

  const loadManualJson = async () => {
    setSyncState('fetching');
    setSyncBaseline(null);
    setMessage('Parsing manual JSON payload…');
    setError('');
    setImageProgress(null);
    setImportProgress(null);
    try {
      const parsed = JSON.parse(manualJson) as unknown;
      const rawRows = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' && 'rows' in parsed ? (parsed as { rows?: unknown }).rows : null;
      if (!Array.isArray(rawRows)) throw new Error('Expected an array or an object with a rows array.');
      const payload = transformCargoToImportPayload(type, rawRows);
      if (payload.rows.length === 0) throw new Error('No usable Cargo rows were found.');
      await preparePreview(payload.rows);
    } catch (caught) {
      setSyncState('error');
      setMessage('');
      setError(caught instanceof Error ? caught.message : 'Manual JSON could not be parsed.');
    }
  };

  const importRows = async () => {
    if (rows.length === 0) {
      setError('Fetch or load rows before importing.');
      return;
    }
    if (!syncBaseline) {
      setError('Fetch or load rows again before importing.');
      return;
    }
    setSyncState('syncing');
    setError('');
    setImportProgress({ processed: 0, total: rows.length });
    let revisionConflict = false;
    try {
      setMessage(`Submitting the complete ${type} snapshot (${rows.length} rows) atomically…`);
      const records = canonicalizeRegistryRecords(type, normalizeRegistryRows(type, rows));
      const contentChecksum = await computeRegistryContentChecksum(type, records);
      const publication = {
        id: await computeRegistryPublicationId({
          registry: type,
          schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
          contentChecksum,
          targetOrigin: syncBaseline.targetOrigin,
          expectedRevision: syncBaseline.revision
        }),
        registry: type,
        schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
        contentChecksum,
        recordCount: records.length,
        expectedRevision: syncBaseline.revision,
        targetOrigin: syncBaseline.targetOrigin
      };
      const response = await fetch(`/api/sync/import/${type}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ rows, publication })
      });
      const body = await response.json() as { success?: boolean; status?: string; processed?: number; chunks?: number; error?: string; issues?: unknown[] };
      if (!response.ok || body.success !== true) {
        if (response.status === 409 || body.status === 'CONFLICT') {
          revisionConflict = true;
          throw new Error('The registry changed after this preview. Fetch or load the data again before importing.');
        }
        const issues = body.issues ? ` ${JSON.stringify(body.issues)}` : '';
        throw new Error(`${body.error ?? `Import failed with HTTP ${response.status}.`}${issues}`);
      }
      const processed = body.processed ?? rows.length;
      setImportProgress({ processed, total: rows.length });
      setSyncState('complete');
      const statementCount = body.chunks ?? 0;
      const statementLabel = statementCount === 1 ? '1 SQL statement' : `${statementCount} SQL statements`;
      setMessage(`Sync successfully completed! Processed ${processed} ${type} in one atomic database batch (${statementLabel}). Existing ownership, notes, and copy state were preserved.`);
    } catch (caught) {
      setSyncState(revisionConflict ? 'idle' : 'preview');
      if (revisionConflict) {
        setRows([]);
        setSyncBaseline(null);
      }
      setImportProgress({ processed: 0, total: rows.length });
      const detail = caught instanceof Error ? caught.message : 'Registry import failed.';
      setError(revisionConflict ? detail : `${detail} The server commits each complete registry snapshot atomically. If this was a network failure, the whole snapshot may already have committed; retrying the same snapshot is safe.`);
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

      {error && <div className="alert alert-error text-sm shadow-sm" role="alert" aria-live="assertive"><span className="min-w-0 [overflow-wrap:anywhere]">{error}</span></div>}
      {message && syncState !== 'syncing' && syncState !== 'complete' && <div className="alert alert-info text-sm shadow-sm" role="status" aria-live="polite">{message}</div>}

      {/* Input / Method Section */}
      <div className="app-surface p-3 sm:p-5">
        <div className="card-body min-w-0 p-0 sm:p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-300 pb-3">
            <div><p className="app-eyebrow">Stage 01</p><h2 className="mt-1 text-lg font-semibold">Select data source</h2></div>
            <div className="tabs tabs-boxed flex flex-wrap bg-base-300 text-xs">
                <button
                type="button"
                className={`tab ${activeTab === 'cargo' ? 'tab-active' : ''}`}
                onClick={() => { setActiveTab('cargo'); setSyncState('idle'); setError(''); setMessage(''); }}
                disabled={busy}
              >
                Wiki API (Cargo)
              </button>
              <button
                type="button"
                className={`tab ${activeTab === 'json' ? 'tab-active' : ''}`}
                onClick={() => { setActiveTab('json'); setSyncState('idle'); setError(''); setMessage(''); }}
                disabled={busy}
              >
                Manual JSON Fallback
              </button>
            </div>
          </div>

          <div className="form-control w-full min-w-0 sm:max-w-md">
            <label htmlFor="sync-registry-type" className="label">
              <span className="label-text font-medium">Target Registry</span>
            </label>
            <select id="sync-registry-type" className="select select-bordered w-full" value={type} disabled={busy} onChange={(e) => { setType(e.target.value as WikiRegistryType); setRows([]); setSyncBaseline(null); setSyncState('idle'); setError(''); setMessage(''); }}>
              <option value="characters">Characters (GBF Wiki Cargo)</option>
              <option value="weapons">Weapons (GBF Wiki Cargo)</option>
              <option value="summons">Summons (GBF Wiki Cargo)</option>
            </select>
          </div>

          {activeTab === 'cargo' ? (
            <div>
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
              <h3 className="font-semibold">How to sync manually</h3>
              <ol className="list-decimal space-y-2 pl-5 text-sm">
                <li>
                  Select a registry above, then{' '}
                  <a className="link link-primary" href={`${WIKI_ENDPOINT}?${buildCargoQueryParams(type, 0, WIKI_MAX_PAGE_LIMIT)}`} target="_blank" rel="noopener noreferrer">
                    open the GBF Wiki Cargo query for {type} (new tab)
                  </a>.
                </li>
                <li>Paste the rows from a trusted Wiki Cargo export as a JSON array or an object with a <code>rows</code> array. If the export has a <code>cargoquery</code> array, copy the rows from that array. If a page returns 500 rows, increase the URL’s <code>offset</code> by 500 and combine the pages into one JSON array before staging.</li>
                <li>Choose Parse &amp; Stage JSON and review the staged count. Choose Discard if you selected the wrong registry or the count looks wrong.</li>
                <li>Choose Confirm &amp; Commit Sync to apply the registry updates.</li>
              </ol>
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
             <div className="text-xs font-mono text-base-content/70 mt-2" role="status" aria-live="polite">
               Fetched {progress.rows} {type} rows (offset {progress.offset})
             </div>
          )}
          {imageProgress && syncState === 'fetching' && (
             <div className="text-xs font-mono text-base-content/70 mt-2" role="status" aria-live="polite">
               Image metadata: {imageProgress.synced} synced, {imageProgress.reused} reused, {imageProgress.preserved} preserved, {imageProgress.missing} missing, {imageProgress.failed} failed.
             </div>
          )}
        </div>
      </div>

      {/* Preview Section */}
      {(syncState === 'preview' || syncState === 'syncing' || syncState === 'complete') && (
        <div className="app-surface p-3 sm:p-5">
          <div className="card-body min-w-0 p-0 sm:p-4 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-300 pb-3">
              <div><p className="app-eyebrow">Stage 02</p><h2 className="mt-1 text-lg font-semibold">Staged diff & impact analysis</h2></div>
              <span className="badge badge-primary font-mono text-xs">{rows.length} Records Staged</span>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 xl:grid-cols-5">
              <div className="app-surface p-4">
                <div className="stat-title whitespace-normal text-xs font-semibold text-success">New Entries</div>
                <div className="stat-value text-2xl text-success">+{stats.newEntries}</div>
                <div className="stat-desc whitespace-normal text-xs">Ready to insert</div>
              </div>
              <div className="app-surface p-4">
                <div className="stat-title whitespace-normal text-xs font-semibold text-warning">Updated Rows</div>
                <div className="stat-value text-2xl text-warning">{stats.updatedRows}</div>
                <div className="stat-desc whitespace-normal text-xs">Metadata changes</div>
              </div>
              <div className="app-surface p-4">
                <div className="stat-title whitespace-normal text-xs font-semibold text-base-content/60">Unchanged</div>
                <div className="stat-value text-2xl text-base-content/60">{stats.unchanged}</div>
                <div className="stat-desc whitespace-normal text-xs">Untouched rows</div>
              </div>
              <div className="app-surface p-4">
                <div className="stat-title whitespace-normal text-xs font-semibold text-info">Protected User Rows</div>
                <div className="stat-value text-2xl text-info">100%</div>
                <div className="stat-desc whitespace-normal text-xs">0 user fields overwritten</div>
              </div>
              <div className="app-surface p-4">
                <div className="stat-title whitespace-normal text-xs font-semibold text-warning">Image Attention</div>
                <div className="stat-value text-2xl text-warning">{(imageProgress?.missing ?? 0) + (imageProgress?.failed ?? 0)}</div>
                <div className="stat-desc whitespace-normal text-xs">Missing or failed lookups</div>
              </div>
            </div>

            {imageProgress && (imageProgress.missing > 0 || imageProgress.failed > 0 || imageProgress.preserved > 0) && <Alert variant={imageProgress.failed > 0 ? 'destructive' : 'default'} role="status"><AlertCircle className="size-4" /><div><AlertTitle>Image diagnostics</AlertTitle><AlertDescription>{imageProgress.synced} synced, {imageProgress.reused} reused, {imageProgress.preserved} existing images preserved, {imageProgress.missing} rows had no image candidate, and {imageProgress.failed} lookups failed. Registry metadata can still be reviewed before import.</AlertDescription></div></Alert>}

            {/* Execution / Progress Log */}
            {syncState === 'syncing' && (
              <div className="space-y-3 bg-base-300/50 p-4 rounded-lg border border-base-300">
                <div className="flex justify-between text-xs font-medium">
                  <span>Executing Sync...</span>
                </div>
                <progress className="progress progress-primary w-full" value={importProgress?.processed ?? 0} max={Math.max(importProgress?.total ?? rows.length, 1)} aria-label={`Imported ${importProgress?.processed ?? 0} of ${importProgress?.total ?? rows.length} staged rows`}></progress>
                <p className="text-right text-xs text-base-content/70">Imported {importProgress?.processed ?? 0} of {importProgress?.total ?? rows.length} staged rows</p>
                <div className="font-mono text-xs bg-base-100 p-3 rounded border border-base-300 max-h-32 overflow-y-auto space-y-1 text-base-content/80">
                  <p className="text-info animate-pulse">[RUN] {message || 'Committing batch to the database...'}</p>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            {syncState === 'preview' && (
              <div className="flex flex-wrap justify-end gap-3 pt-2">
                <button type="button" onClick={() => { setSyncState('idle'); setRows([]); setSyncBaseline(null); }} className="btn btn-ghost btn-sm">
                  Discard
                </button>
                <button type="button" onClick={() => void importRows()} className="btn btn-success min-h-9 h-auto py-2 whitespace-normal text-white" disabled={busy}>
                  <Play aria-hidden="true" className="size-4" /> Confirm & Commit Sync ({rows.length} Changes)
                </button>
              </div>
            )}

            {syncState === 'complete' && (
              <div className="alert alert-success text-sm shadow-sm" role="status" aria-live="polite">
                <CheckCircle2 aria-hidden="true" className="size-5" /><span>{message}</span>
                <button type="button" onClick={() => { setSyncState('idle'); setRows([]); setSyncBaseline(null); }} className="btn btn-xs btn-outline ml-auto">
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
