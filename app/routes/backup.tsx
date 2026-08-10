import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { PageHeader } from '../lib/components/page-header';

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
    <div className="space-y-8 max-w-4xl mx-auto">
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-base-200 p-6 rounded-xl border border-base-300 space-y-4">
          <h2 className="text-lg font-semibold text-base-content">Create Full Backup</h2>
          <p className="text-xs text-base-content/70">
            Download your full account backup containing all character copy states, weapon copies, summon copies, grids, and teams.
          </p>
          <button onClick={handleDownloadBackup} disabled={loading} className="btn btn-primary w-full">
            Download Backup JSON (Schema v9)
          </button>
        </div>

        <div className="bg-base-200 p-6 rounded-xl border border-base-300 space-y-4">
          <h2 className="text-lg font-semibold text-base-content">Restore Backup JSON</h2>
          <p className="text-xs text-base-content/70">
            Upload a valid JSON backup file to overwrite current account state.
          </p>
          <label htmlFor="backup-file" className="sr-only">Backup JSON file</label>
          <input id="backup-file" type="file" accept=".json" onChange={handleFileChange} className="file-input file-input-bordered w-full text-xs" />
        </div>
      </div>

      {restoreText && (
        <div className="bg-base-200 p-6 rounded-xl border border-base-300 space-y-6">
          <h2 className="text-lg font-semibold text-warning">Danger Zone — Confirm Database Overwrite</h2>
          <p className="text-xs text-base-content/70">
            To confirm database restore, type <code className="font-mono text-warning">RESTORE FULL DATABASE BACKUP</code> below:
          </p>
          <label htmlFor="restore-confirmation" className="sr-only">Restore confirmation</label>
          <input
            id="restore-confirmation"
            type="text"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder="RESTORE FULL DATABASE BACKUP"
            className="input input-bordered w-full font-mono text-sm"
          />
          <button onClick={handleRestore} disabled={loading || confirmation !== 'RESTORE FULL DATABASE BACKUP'} className="btn btn-error w-full">
            {loading ? 'Restoring Database...' : 'Execute Destructive Restore'}
          </button>
        </div>
      )}
    </div>
  );
}
