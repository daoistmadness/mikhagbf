import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { getQuestionPlaceholder, type PromptIntent, type PromptModel, type PromptDetail } from '../lib/prompt-builder';
import { PageHeader } from '../lib/components/page-header';

export const Route = createFileRoute('/export')({
  component: ExportPage
});

function ExportPage() {
  const [scope, setScope] = useState('full');
  const [element, setElement] = useState('Fire');
  const [intent, setIntent] = useState<PromptIntent>('analyze');
  const [model, setModel] = useState<PromptModel>('openai');
  const [detail, setDetail] = useState<PromptDetail>('full');
  const [userQuestion, setUserQuestion] = useState('');
  const [generatedPrompt, setGeneratedPrompt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({
        scope,
        element,
        format: detail === 'fast-names-only' || detail === 'characters-only' ? 'compact' : 'nested'
      });
      const res = await fetch(`/api/export/roster?${query.toString()}`);
      if (!res.ok) {
        setGeneratedPrompt('Failed to fetch roster export data.');
        return;
      }
      const json = await res.text();
      let prefix = '';
      if (detail === 'fast-names-only') {
        prefix = '[LIMITATION WARNING] This is a fast names-only payload. Level, awakening, and readiness data are omitted.\n\n';
      } else if (detail === 'characters-only') {
        prefix = '[LIMITATION WARNING] This payload contains characters only. Weapons, summons, and grid setups are omitted.\n\n';
      }
      const q = userQuestion || getQuestionPlaceholder(intent, element);
      setGeneratedPrompt(`${prefix}=== USER QUESTION ===\n${q}\n\n=== ACCOUNT DATA (EXPORT V2.2.0) ===\n${json}`);
    } catch {
      setGeneratedPrompt('Error generating prompt export.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (generatedPrompt) {
      navigator.clipboard.writeText(generatedPrompt);
    }
  };

  const handleDownload = () => {
    if (!generatedPrompt) return;
    const blob = new Blob([generatedPrompt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gbf-export-${scope}-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Output" title="Export & AI prompt builder" description="Generate structured schema 2.2.0 JSON or copy optimized prompts for AI tactical analysis." actions={<span className="badge badge-outline">Private export</span>} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-6 bg-base-200 p-6 rounded-xl border border-base-300">
          <h2 className="text-lg font-semibold text-base-content">1. Export Options</h2>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
              Scope
            </label>
            <select value={scope} onChange={(e) => setScope(e.target.value)} className="select select-bordered w-full">
              <option value="full">Full Account Export</option>
              <option value="owned-characters">Owned Characters Only</option>
              <option value="characters">Characters by Element</option>
              <option value="team">Team by Element</option>
              <option value="element">Element Package</option>
            </select>
          </div>

          {['characters', 'team', 'element'].includes(scope) && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
                Element
              </label>
              <select value={element} onChange={(e) => setElement(e.target.value)} className="select select-bordered w-full">
                {['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'].map((el) => (
                  <option key={el} value={el}>{el}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
              Prompt Detail
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'full', label: 'Full Detail' },
                { id: 'compact', label: 'Compact' },
                { id: 'fast-names-only', label: 'Fast Names Only' },
                { id: 'characters-only', label: 'Characters Only' }
              ].map((d) => (
                <button
                  key={d.id}
                  onClick={() => setDetail(d.id as PromptDetail)}
                  className={`btn btn-sm ${detail === d.id ? 'btn-primary' : 'btn-outline'}`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
              AI Target Model
            </label>
            <select value={model} onChange={(e) => setModel(e.target.value as PromptModel)} className="select select-bordered w-full">
              <option value="openai">OpenAI (ChatGPT)</option>
              <option value="gemini">Google Gemini</option>
              <option value="claude">Anthropic Claude</option>
              <option value="grok">xAI Grok</option>
              <option value="universal">Universal Markdown</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
              Question / Prompt Goal
            </label>
            <textarea
              value={userQuestion}
              onChange={(e) => setUserQuestion(e.target.value)}
              placeholder={getQuestionPlaceholder(intent, element)}
              rows={3}
              className="textarea textarea-bordered w-full text-sm"
            />
          </div>

          <button onClick={handleGenerate} disabled={loading} className="btn btn-primary w-full">
            {loading ? 'Building Prompt...' : 'Generate AI Prompt'}
          </button>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-base-content">Generated Prompt Output</h2>
            {generatedPrompt && (
              <div className="flex gap-2">
                <button onClick={handleCopy} className="btn btn-sm btn-outline">
                  Copy Prompt
                </button>
                <button onClick={handleDownload} className="btn btn-sm btn-secondary">
                  Download
                </button>
              </div>
            )}
          </div>

          {generatedPrompt ? (
            <textarea
              readOnly
              value={generatedPrompt}
              className="textarea textarea-bordered w-full h-[550px] font-mono text-xs leading-relaxed select-all bg-base-200"
            />
          ) : (
            <div className="flex h-[550px] items-center justify-center rounded-xl border-2 border-dashed border-base-300 p-8 text-center text-base-content/50">
              Select your export options on the left and click "Generate AI Prompt".
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
