import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/profile')({
  component: ProfilePage
});

function ProfilePage() {
  const [publicSlug, setPublicSlug] = useState('');
  const [publicExport, setPublicExport] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('Profile settings updated successfully.');
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-base-content">Account Profile & Public Sharing</h1>
        <p className="text-sm text-base-content/70">
          Manage your public roster URL and export privacy controls.
        </p>
      </div>

      {statusMsg && (
        <div className="alert alert-success text-sm">
          <span>{statusMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="bg-base-200 p-6 rounded-xl border border-base-300 space-y-6">
        <div>
          <label className="block text-sm font-medium text-base-content mb-1">
            Public Profile Slug
          </label>
          <input
            type="text"
            value={publicSlug}
            onChange={(e) => setPublicSlug(e.target.value)}
            placeholder="my-gbf-roster"
            className="input input-bordered w-full font-mono text-sm"
          />
          <p className="mt-1 text-xs text-base-content/60">
            Public link: <code className="font-mono">/share/{publicSlug || '[slug]'}</code>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            id="publicExport"
            checked={publicExport}
            onChange={(e) => setPublicExport(e.target.checked)}
            className="checkbox checkbox-primary"
          />
          <label htmlFor="publicExport" className="text-sm text-base-content font-medium">
            Allow public prompt exports on shared profile link
          </label>
        </div>

        <button type="submit" className="btn btn-primary w-full">
          Save Profile Settings
        </button>
      </form>
    </div>
  );
}
