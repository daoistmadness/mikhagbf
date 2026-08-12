import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { PageHeader } from '../lib/components/page-header';
import { AlertTriangle, Download, FileJson2, ShieldCheck, Upload } from 'lucide-react';

export const Route = createFileRoute('/backup')({
  component: BackupPage
});

function BackupPage() {
  const [restoreText, setRestoreText] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleDownloadBackup = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/backup/export');
      if (!res.ok) {
        setErrorMsg('Failed to generate backup.');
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
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setRestoreText(event.target?.result as string || '');
    };
    reader.readAsText(file);
  };

  const handleRestore = async () => {
    if (confirmation !== 'RESTORE FULL DATABASE BACKUP') {
      setErrorMsg('Exact confirmation string "RESTORE FULL DATABASE BACKUP" is required.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const backupData = JSON.parse(restoreText);
      const res = await fetch('/api/backup/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backup: backupData, confirmation, allow_destructive_restore: true })
      });
      const data = await res.json() as { success?: boolean; error?: string };
      if (!res.ok || data.success !== true) {
        setErrorMsg(data.error || 'Restore failed.');
      } else {
        setStatusMsg('Database restored successfully!');
      }
    } catch {
      setErrorMsg('Invalid JSON format or network error during restore.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader eyebrow="Output / Safety" title="Database backup & restore" description="Export a complete JSON backup of your account copy state or perform a transactional restore." actions={<span className="badge badge-warning badge-outline">Destructive restore protected</span>} />

      {statusMsg && (
        <div className="alert alert-success text-sm">
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="alert alert-error text-sm">
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Export</p><h2 className="mt-2 text-xl font-semibold">Create full backup</h2></div><Download aria-hidden="true" className="size-5 text-primary" /></div>
          <p className="mt-4 text-sm leading-6 text-base-content/65">
            Download your full account backup containing all character copy states, weapon copies, summon copies, grids, and teams.
          </p>
          <div className="mt-5 rounded-xl border border-border bg-muted/35 p-3"><div className="flex items-center gap-3"><FileJson2 aria-hidden="true" className="size-5 text-primary" /><div><p className="text-sm font-medium">Mikhagbf JSON</p><p className="text-xs text-base-content/55">Backup schema v9</p></div></div></div>
          <button onClick={handleDownloadBackup} disabled={loading} className="btn btn-primary mt-5 w-full">
            <Download aria-hidden="true" className="size-4" /> Download Backup JSON (Schema v9)
          </button>
        </section>

        <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Import</p><h2 className="mt-2 text-xl font-semibold">Restore backup JSON</h2></div><Upload aria-hidden="true" className="size-5 text-primary" /></div>
          <p className="mt-4 text-sm leading-6 text-base-content/65">
            Upload a valid JSON backup file to overwrite current account state.
          </p>
          <label htmlFor="backup-file" className="mt-5 block text-xs font-medium">Backup JSON file</label>
          <input id="backup-file" type="file" accept=".json" onChange={handleFileChange} className="file-input file-input-bordered mt-2 w-full text-xs" />
          <p className="mt-2 text-xs text-base-content/50">Selecting a file does not restore it. Confirmation is required below.</p>
        </section>
      </div>

      {restoreText && (
        <section className="app-surface border-error/35 p-5"><div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-error/10 text-error"><AlertTriangle aria-hidden="true" className="size-5" /></span><div><p className="app-eyebrow text-error">Destructive restore</p><h2 className="mt-1 text-xl font-semibold">Danger Zone — Confirm database overwrite</h2></div></div>
          <p className="text-xs text-base-content/70">
            To confirm database restore, type <code className="font-mono text-warning">RESTORE FULL DATABASE BACKUP</code> below:
          </p>
          <label htmlFor="restore-confirmation" className="block text-xs font-medium">Restore confirmation</label>
          <input
            id="restore-confirmation"
            type="text"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder="RESTORE FULL DATABASE BACKUP"
            className="input input-bordered w-full font-mono text-sm"
          />
          <div className="flex items-center gap-2 text-xs text-base-content/55"><ShieldCheck aria-hidden="true" className="size-4" /> The server validates account ownership and restores transactionally.</div>
          <button onClick={handleRestore} disabled={loading || confirmation !== 'RESTORE FULL DATABASE BACKUP'} className="btn btn-error w-full">
            {loading ? 'Restoring Database...' : 'Execute Destructive Restore'}
          </button>
        </section>
      )}
    </div>
  );
}
