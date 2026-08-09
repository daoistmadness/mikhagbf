import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { apiFetch, type ServerLoaderContext } from '../lib/api-fetch';
import {
  canonicalCargoName,
  fetchAllCargoRows,
  resolveImagesForImport,
  transformCargoToImportPayload,
  type CargoProgress,
  type CargoRow,
  type ExistingImageRow,
  type WikiImageProgress,
  type WikiRegistryType
} from '../lib/wiki-sync';

type SyncState = 'idle' | 'fetching' | 'ready' | 'importing' | 'done' | 'error';
type RegistryResponse = { data: ExistingImageRow[]; total: number; limit: number; offset: number };

export const Route = createFileRoute('/sync-tool')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }) => {
    const response = await apiFetch('/api/wiki', undefined, serverContext);
    if (response.status === 401) throw new Error('Sign in to use the administrator sync tool.');
    if (response.status === 403) throw new Error('Administrator privileges are required for registry synchronization.');
    return null;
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

function progressLabel(type: WikiRegistryType, progress: CargoProgress | null) {
  if (!progress) return `Fetch ${type} from GBF Wiki`;
  return `Fetched ${progress.rows} ${type} rows (offset ${progress.offset})`;
}

function SyncToolPage() {
  const [type, setType] = useState<WikiRegistryType>('characters');
  const [state, setState] = useState<SyncState>('idle');
  const [rows, setRows] = useState<CargoRow[]>([]);
  const [manualJson, setManualJson] = useState('');
  const [progress, setProgress] = useState<CargoProgress | null>(null);
  const [imageProgress, setImageProgress] = useState<WikiImageProgress | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const fetchRows = async () => {
    setState('fetching');
    setRows([]);
    setProgress(null);
    setImageProgress(null);
    setMessage('');
    setError('');
    try {
      const fetched = await fetchAllCargoRows(type, { onProgress: setProgress });
      const payload = transformCargoToImportPayload(type, fetched);
      setRows(payload.rows);
      setState('ready');
      setMessage(`Prepared ${payload.rows.length} unique ${type} rows. Review the preview before importing.`);
    } catch (caught) {
      setState('error');
      setError(caught instanceof Error ? caught.message : 'GBF Wiki fetch failed.');
    }
  };

  const loadManualJson = () => {
    setMessage('');
    setError('');
    try {
      const parsed = JSON.parse(manualJson) as unknown;
      const rawRows = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' && 'rows' in parsed ? (parsed as { rows?: unknown }).rows : null;
      if (!Array.isArray(rawRows)) throw new Error('Expected an array or an object with a rows array.');
      const payload = transformCargoToImportPayload(type, rawRows);
      if (payload.rows.length === 0) throw new Error('No usable Cargo rows were found.');
      setRows(payload.rows);
      setState('ready');
      setMessage(`Prepared ${payload.rows.length} unique ${type} rows from manual JSON.`);
    } catch (caught) {
      setState('error');
      setError(caught instanceof Error ? caught.message : 'Manual JSON could not be parsed.');
    }
  };

  const importRows = async () => {
    if (rows.length === 0) {
      setError('Fetch or load rows before importing.');
      return;
    }
    setState('importing');
    setError('');
    setMessage('Loading the existing registry and resolving safe image metadata…');
    try {
      const existingRows = await fetchRegistryRows(type);
      const resolved = await resolveImagesForImport(type, rows, existingRows, { onProgress: setImageProgress });
      const response = await fetch(`/api/sync/import/${type}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rows: resolved.rows })
      });
      const body = await response.json() as { success?: boolean; processed?: number; error?: string; details?: string };
      if (!response.ok || body.success !== true) throw new Error(body.error ?? body.details ?? `Import failed with HTTP ${response.status}.`);
      setState('done');
      setMessage(`Imported ${body.processed ?? rows.length} ${type}. Existing ownership, notes, and copy state were preserved.`);
    } catch (caught) {
      setState('error');
      setError(caught instanceof Error ? caught.message : 'Registry import failed.');
    } finally {
      setImageProgress(null);
    }
  };

  const busy = state === 'fetching' || state === 'importing';
  const previewNames = rows.slice(0, 8).map((row) => canonicalCargoName(type, row)).filter(Boolean);

  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
    <header>
      <h1 className="text-3xl font-bold">Sync Tool</h1>
      <p className="mt-2 text-base-content/70">Fetch public GBF Wiki Cargo data in your browser, review it, then explicitly import the shared registry catalog.</p>
    </header>

    <section className="alert alert-warning border border-warning/30 bg-warning/10">
      <div>
        <p className="font-semibold">Safe sync policy</p>
        <p className="text-sm">Sync never deletes missing registry rows and never overwrites user-owned character ownership, notes, weapon copies, or summon copies. GBF Wiki may present a Cloudflare challenge; use manual JSON import or the local CLI fallback if that happens.</p>
      </div>
    </section>

    {message && <div className="alert alert-info" role="status"><span>{message}</span></div>}
    {error && <div className="alert alert-error" role="alert"><span>{error}</span></div>}

    <section className="card border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body gap-5">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label className="form-control">
            <span className="label-text">Registry type</span>
            <select className="select select-bordered" value={type} disabled={busy} onChange={(event) => { setType(event.target.value as WikiRegistryType); setRows([]); setState('idle'); setMessage(''); setError(''); }}>
              <option value="characters">Characters</option>
              <option value="weapons">Weapons</option>
              <option value="summons">Summons</option>
            </select>
          </label>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void fetchRows()}>{busy && state === 'fetching' ? 'Fetching…' : progressLabel(type, progress)}</button>
        </div>

        {state === 'fetching' && <progress className="progress progress-primary w-full" aria-label={`Fetching ${type}`} />}

        {rows.length > 0 && <div className="rounded-box border border-base-300 bg-base-200 p-4" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Preview</h2>
            <span className="badge badge-primary badge-outline">{rows.length} unique rows</span>
          </div>
          <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
            {previewNames.map((name) => <li key={name} className="truncate">{name}</li>)}
          </ul>
          {rows.length > previewNames.length && <p className="mt-2 text-xs text-base-content/60">Showing the first {previewNames.length} names.</p>}
          <button type="button" className="btn btn-secondary mt-4 w-full sm:w-auto" disabled={busy} onClick={() => void importRows()}>{state === 'importing' ? 'Importing safely…' : 'Import reviewed rows'}</button>
        </div>}

        {imageProgress && <div className="text-sm text-base-content/70" role="status">Image metadata: {imageProgress.synced} synced, {imageProgress.reused} reused, {imageProgress.preserved} preserved, {imageProgress.failed} failed.</div>}
      </div>
    </section>

    <section className="card border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body gap-4">
        <div>
          <h2 className="text-lg font-semibold">Manual JSON fallback</h2>
          <p className="mt-1 text-sm text-base-content/70">Paste a Cargo response or a rows array when the wiki blocks browser fetching. This still goes through the same preview and admin import validation.</p>
        </div>
        <label className="form-control">
          <span className="label-text">Cargo JSON</span>
          <textarea className="textarea textarea-bordered min-h-48 font-mono text-sm" value={manualJson} disabled={busy} onChange={(event) => setManualJson(event.target.value)} placeholder='{"rows":[{"title":{"name":"Example"}}]}' />
        </label>
        <button type="button" className="btn btn-outline w-full sm:w-auto" disabled={busy || !manualJson.trim()} onClick={loadManualJson}>Prepare manual JSON</button>
      </div>
    </section>
  </main>;
}
