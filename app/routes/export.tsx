import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { getQuestionPlaceholder, type PromptIntent, type PromptModel, type PromptDetail } from '../lib/prompt-builder';
import { PageHeader } from '../lib/components/page-header';
import { Bot, ClipboardCopy, Download, FileJson2, SlidersHorizontal } from 'lucide-react';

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

      <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <section className="app-surface p-5">
          <div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Configuration</p><h2 className="mt-2 text-xl font-semibold">Export options</h2></div><SlidersHorizontal aria-hidden="true" className="size-5 text-primary" /></div>
          <div className="mt-5 space-y-5">

          <div>
            <label htmlFor="export-scope" className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
              Scope
            </label>
            <select id="export-scope" value={scope} onChange={(e) => setScope(e.target.value)} className="select select-bordered select-sm w-full">
              <option value="full">Full Account Export</option>
              <option value="owned-characters">Owned Characters Only</option>
              <option value="characters">Characters by Element</option>
              <option value="team">Team by Element</option>
              <option value="element">Element Package</option>
            </select>
          </div>

          {['characters', 'team', 'element'].includes(scope) && (
            <div>
              <label htmlFor="export-element" className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
                Element
              </label>
              <select id="export-element" value={element} onChange={(e) => setElement(e.target.value)} className="select select-bordered select-sm w-full">
                {['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'].map((el) => (
                  <option key={el} value={el}>{el}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <p className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
              Prompt Detail
            </p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Prompt detail">
              {[
                { id: 'full', label: 'Full Detail' },
                { id: 'compact', label: 'Compact' },
                { id: 'fast-names-only', label: 'Fast Names Only' },
                { id: 'characters-only', label: 'Characters Only' }
              ].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDetail(d.id as PromptDetail)}
                  className={`btn btn-sm min-h-10 ${detail === d.id ? 'btn-primary' : 'btn-outline'}`}
                  aria-pressed={detail === d.id}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="export-model" className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
              AI Target Model
            </label>
            <select id="export-model" value={model} onChange={(e) => setModel(e.target.value as PromptModel)} className="select select-bordered select-sm w-full">
              <option value="openai">OpenAI (ChatGPT)</option>
              <option value="gemini">Google Gemini</option>
              <option value="claude">Anthropic Claude</option>
              <option value="grok">xAI Grok</option>
              <option value="universal">Universal Markdown</option>
            </select>
          </div>

          <div>
            <label htmlFor="export-question" className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
              Question / Prompt Goal
            </label>
            <textarea
              id="export-question"
              value={userQuestion}
              onChange={(e) => setUserQuestion(e.target.value)}
              placeholder={getQuestionPlaceholder(intent, element)}
              rows={3}
              className="textarea textarea-bordered w-full text-sm"
            />
          </div>

          <button type="button" onClick={handleGenerate} disabled={loading} className="btn btn-primary w-full">
            <Bot aria-hidden="true" className="size-4" />
            {loading ? 'Building Prompt...' : 'Generate AI Prompt'}
          </button>
          </div>
        </section>

        <section className="app-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div><p className="app-eyebrow">Private output</p><h2 className="mt-1 text-lg font-semibold">Generated prompt</h2></div>
            {generatedPrompt && (
              <div className="flex gap-2">
                <button onClick={handleCopy} className="btn btn-sm btn-outline">
                  <ClipboardCopy aria-hidden="true" className="size-4" /> Copy Prompt
                </button>
                <button onClick={handleDownload} className="btn btn-sm btn-secondary">
                  <Download aria-hidden="true" className="size-4" /> Download
                </button>
              </div>
            )}
          </div>

          {generatedPrompt ? (
            <textarea
              readOnly
              value={generatedPrompt}
              aria-label="Generated prompt output"
              className="textarea export-output h-[34rem] w-full resize-none rounded-none border-0 bg-muted/35 p-5 font-mono focus:outline-none"
            />
          ) : (
            <div className="grid min-h-[34rem] place-items-center p-8 text-center text-base-content/50"><div><FileJson2 aria-hidden="true" className="mx-auto size-9" /><p className="mt-3 font-medium text-base-content/70">No prompt generated yet.</p><p className="mt-1 max-w-sm text-sm">Choose a scope and detail level, then generate a private export.</p></div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
