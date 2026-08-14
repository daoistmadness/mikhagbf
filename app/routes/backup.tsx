import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { PageHeader } from '../lib/components/page-header';
import { AlertTriangle, Download, FileJson2, ShieldCheck, Upload } from 'lucide-react';

const BACKUP_TYPE = 'mikhagbf_user_backup';
const SUPPORTED_BACKUP_SCHEMA_VERSIONS = [9, 8, 7] as const;
const RESTORE_CONFIRMATION = 'RESTORE FULL DATABASE BACKUP';

type BackupPreview = {
  schemaVersion: number;
  userId: string;
  totalRows: number;
  tableCounts: Array<{ name: string; rows: number }>;
};

type BackupPreviewResult = { ok: true; preview: BackupPreview } | { ok: false; error: string };

function previewBackup(value: unknown): BackupPreviewResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, error: 'Backup payload must be a JSON object.' };
  const backup = value as Record<string, unknown>;
  const meta = backup.meta;
  const tables = backup.tables;
  if (!meta || typeof meta !== 'object' || Array.isArray(meta) || !tables || typeof tables !== 'object' || Array.isArray(tables)) {
    return { ok: false, error: 'Backup is missing required meta or tables objects.' };
  }
  const backupMeta = meta as Record<string, unknown>;
  if (backupMeta.backup_type !== BACKUP_TYPE) return { ok: false, error: 'Backup type does not match this database restore format.' };
  if (!SUPPORTED_BACKUP_SCHEMA_VERSIONS.includes(backupMeta.schema_version as (typeof SUPPORTED_BACKUP_SCHEMA_VERSIONS)[number])) {
    return { ok: false, error: 'Backup schema version is not supported by this application.' };
  }
  if (typeof backupMeta.user_id !== 'string' || !backupMeta.user_id) return { ok: false, error: 'Backup is missing user scope metadata.' };

  const tableCounts: Array<{ name: string; rows: number }> = [];
  for (const [name, rows] of Object.entries(tables)) {
    if (!Array.isArray(rows)) return { ok: false, error: `Backup table ${name} must be an array.` };
    tableCounts.push({ name, rows: rows.length });
  }
  const totalRows = tableCounts.reduce((total, table) => total + table.rows, 0);
  return {
    ok: true,
    preview: {
      schemaVersion: Number(backupMeta.schema_version),
      userId: backupMeta.user_id,
      totalRows,
      tableCounts
    }
  };
}

export const Route = createFileRoute('/backup')({
  component: BackupPage
});

function BackupPage() {
  const [restoreText, setRestoreText] = useState('');
  const [restoreFileName, setRestoreFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [operation, setOperation] = useState<'download' | 'restore' | null>(null);

  const handleDownloadBackup = async () => {
    setOperation('download');
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/backup/export');
      if (!res.ok) {
        setErrorMsg(`Failed to generate backup (HTTP ${res.status}).`);
        return;
      }
      const data = await res.text();
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mikhagbf-backup-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg('Backup downloaded successfully.');
    } catch {
      setErrorMsg('Network error downloading backup.');
    } finally {
      setOperation(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreFileName(file.name);
    setRestoreText('');
    setPreview(null);
    setConfirmation('');
    setStatusMsg(null);
    setErrorMsg(null);

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setRestoreText(text);
      try {
        const result = previewBackup(JSON.parse(text) as unknown);
        if (!result.ok) {
          setErrorMsg(result.error);
          return;
        }
        setPreview(result.preview);
      } catch {
        setErrorMsg('Selected backup file is not valid JSON.');
      }
    };
    reader.onerror = () => setErrorMsg('Could not read the selected backup file.');
    reader.readAsText(file);
  };

  const handleRestore = async () => {
    if (!preview) {
      setErrorMsg('Select a valid backup file before restoring.');
      return;
    }
    if (confirmation !== RESTORE_CONFIRMATION) {
      setErrorMsg(`Exact confirmation string "${RESTORE_CONFIRMATION}" is required.`);
      return;
    }

    setOperation('restore');
    setErrorMsg(null);
    setStatusMsg(null);

    let backupData: unknown;
    try {
      backupData = JSON.parse(restoreText) as unknown;
    } catch {
      setErrorMsg('Backup JSON is no longer valid. Select the file again before restoring.');
      setOperation(null);
      return;
    }
    const currentPreview = previewBackup(backupData);
    if (!currentPreview.ok) {
      setPreview(null);
      setErrorMsg(currentPreview.error);
      setOperation(null);
      return;
    }

    try {
      const res = await fetch('/api/backup/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backup: backupData, confirmation: RESTORE_CONFIRMATION, allow_destructive_restore: true })
      });
      const data = await res.json().catch(() => ({})) as { success?: boolean; error?: string; total_rows?: number };
      if (!res.ok || data.success !== true) {
        setErrorMsg(data.error || `Restore failed (HTTP ${res.status}).`);
      } else {
        setStatusMsg(`Database restored successfully. ${data.total_rows ?? currentPreview.preview.totalRows} rows restored transactionally.`);
      }
    } catch {
      setErrorMsg('Network error during restore. No success was reported.');
    } finally {
      setOperation(null);
    }
  };

  const loading = operation !== null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader eyebrow="Output / Safety" title="Database backup & restore" description="Export a complete JSON backup of your account copy state or perform a transactional restore." actions={<span className="badge badge-warning badge-outline">Destructive restore protected</span>} />

      {statusMsg && <div className="alert alert-success text-sm" role="status" aria-live="polite"><span>{statusMsg}</span></div>}
      {errorMsg && <div className="alert alert-error text-sm" role="alert" aria-live="assertive"><span>{errorMsg}</span></div>}

      <div className="grid gap-5 md:grid-cols-2">
        <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Export</p><h2 className="mt-2 text-xl font-semibold">Create full backup</h2></div><Download aria-hidden="true" className="size-5 text-primary" /></div>
          <p className="mt-4 text-sm leading-6 text-base-content/65">Download your full account backup containing all character copy states, weapon copies, summon copies, grids, and teams.</p>
          <div className="mt-5 rounded-xl border border-border bg-muted/35 p-3"><div className="flex items-center gap-3"><FileJson2 aria-hidden="true" className="size-5 text-primary" /><div><p className="text-sm font-medium">Mikhagbf JSON</p><p className="text-xs text-base-content/55">Backup schema v9</p></div></div></div>
          <button type="button" onClick={handleDownloadBackup} disabled={loading} className="btn btn-primary mt-5 w-full">
            <Download aria-hidden="true" className="size-4" /> {operation === 'download' ? 'Generating Backup...' : 'Download Backup JSON (Schema v9)'}
          </button>
        </section>

        <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Import</p><h2 className="mt-2 text-xl font-semibold">Restore backup JSON</h2></div><Upload aria-hidden="true" className="size-5 text-primary" /></div>
          <p className="mt-4 text-sm leading-6 text-base-content/65">Upload a valid JSON backup file to overwrite current account state.</p>
          <label htmlFor="backup-file" className="mt-5 block text-xs font-medium">Backup JSON file</label>
          <input id="backup-file" type="file" accept=".json" onChange={handleFileChange} disabled={loading} className="file-input file-input-bordered mt-2 w-full text-xs" />
          <p className="mt-2 text-xs text-base-content/50">Selecting a file does not restore it. Confirmation is required below.</p>
          {restoreFileName && <p className="mt-2 truncate text-xs text-base-content/70" role="status" aria-live="polite">Selected: {restoreFileName}</p>}
        </section>
      </div>

      {preview && (
        <section className="app-surface p-5" aria-label="Restore preview">
          <div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Restore preview</p><h2 className="mt-1 text-xl font-semibold">Schema v{preview.schemaVersion} · {preview.totalRows} rows</h2></div><span className="badge badge-info badge-outline">Server revalidates</span></div>
          <p className="mt-3 text-sm text-base-content/70">Counts below are read from the selected file. The server still verifies schema columns, account ownership, and the transactional restore before any database change.</p>
          <p className="mt-2 text-xs text-base-content/55">Backup account scope: <span className="font-mono">{preview.userId}</span></p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{preview.tableCounts.map((table) => <div key={table.name} className="rounded-lg border border-border bg-muted/25 px-3 py-2"><div className="truncate text-xs text-base-content/60">{table.name}</div><div className="font-mono text-sm font-semibold">{table.rows}</div></div>)}</div>
        </section>
      )}

      {restoreText && (
        <section className="app-surface border-error/35 p-5"><div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-error/10 text-error"><AlertTriangle aria-hidden="true" className="size-5" /></span><div><p className="app-eyebrow text-error">Destructive restore</p><h2 className="mt-1 text-xl font-semibold">Danger Zone — Confirm database overwrite</h2></div></div>
          <p className="text-xs text-base-content/70">To confirm database restore, type <code className="font-mono text-warning">RESTORE FULL DATABASE BACKUP</code> below:</p>
          <label htmlFor="restore-confirmation" className="block text-xs font-medium">Restore confirmation</label>
          <input id="restore-confirmation" type="text" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} placeholder="RESTORE FULL DATABASE BACKUP" className="input input-bordered w-full font-mono text-sm" />
          <div className="flex items-center gap-2 text-xs text-base-content/55"><ShieldCheck aria-hidden="true" className="size-4" /> The server validates account ownership and restores transactionally. Client preview is not an ownership check.</div>
          {!preview && <p className="text-xs text-error">Restore is unavailable until the selected file passes the basic JSON and schema preview.</p>}
          <button type="button" onClick={handleRestore} disabled={loading || !preview || confirmation !== RESTORE_CONFIRMATION} className="btn btn-error w-full">
            {operation === 'restore' ? 'Restoring Database...' : 'Execute Destructive Restore'}
          </button>
        </section>
      )}
    </div>
  );
}
