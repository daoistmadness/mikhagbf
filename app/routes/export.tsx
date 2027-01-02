import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import {
  buildFullPrompt,
  getQuestionPlaceholder,
  TARGET_CONTENTS,
  TARGET_CONTENT_LABELS,
  type PromptIntent,
  type PromptModel,
  type PromptDetail,
  type TargetContent
} from '../lib/prompt-builder';
import { PageHeader } from '../lib/components/page-header';
import { Bot, ClipboardCopy, Download, FileJson2, SlidersHorizontal } from 'lucide-react';

export const Route = createFileRoute('/export')({
  component: ExportPage
});

function ExportPage() {
  const [scope, setScope] = useState('full');
  const [element, setElement] = useState('Fire');
  const [intent, setIntent] = useState<PromptIntent>('analyze');
  const [targetContent, setTargetContent] = useState<TargetContent>('general_farming');
  const [customTargetContext, setCustomTargetContext] = useState('');
  const [model, setModel] = useState<PromptModel>('openai');
  const [detail, setDetail] = useState<PromptDetail>('full');
  const [userQuestion, setUserQuestion] = useState('');
  const [output, setOutput] = useState<{ prompt: string; inputKey: string } | null>(null);
  const [failedRefreshInputKey, setFailedRefreshInputKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copying, setCopying] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'status' | 'error'; message: string } | null>(null);

  const promptInputs = { intent, model, scope, element, promptDetail: detail, userQuestion, targetContent, customTargetContext };
  const inputKey = JSON.stringify(promptInputs);
  const generatedPrompt = output?.prompt;
  const stale = output !== null && (output.inputKey !== inputKey || output.inputKey === failedRefreshInputKey);
  const staleMessage = output?.inputKey !== inputKey
    ? 'Prompt options changed. Generate again before copying or downloading.'
    : 'The latest refresh failed. This is the last successful prompt; generate again before copying or downloading.';
  const outputUnavailable = loading || stale;

  const handleGenerate = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const query = new URLSearchParams({
        scope,
        element,
        format: detail === 'fast-names-only' || detail === 'characters-only' ? 'compact' : 'nested'
      });
      const res = await fetch(`/api/export/roster?${query.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error || `Roster export failed (HTTP ${res.status}).`);
      }
      const json = await res.text();
      const prompt = buildFullPrompt(promptInputs, json);
      setOutput({ prompt, inputKey });
      setFailedRefreshInputKey(null);
      setFeedback({ kind: 'status', message: 'Prompt generated from the private export schema 2.2.0 payload.' });
    } catch (error) {
      setFailedRefreshInputKey(inputKey);
      setFeedback({ kind: 'error', message: error instanceof Error ? error.message : 'Error generating prompt export.' });
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedPrompt || outputUnavailable) return;
    setCopying(true);
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setFeedback({ kind: 'status', message: 'Prompt copied to the clipboard.' });
    } catch {
      setFeedback({ kind: 'error', message: 'Could not copy the prompt. Select the output text and copy it manually.' });
    } finally {
      setCopying(false);
    }
  };

  const handleDownload = () => {
    if (!generatedPrompt || outputUnavailable) return;
    const blob = new Blob([generatedPrompt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gbf-export-${scope}-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ kind: 'status', message: 'Prompt download started.' });
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Output" title="Export & AI prompt builder" description="Generate structured schema 2.2.0 JSON or copy optimized prompts for AI tactical analysis." actions={<span className="badge badge-outline">Private export · Schema 2.2.0</span>} />

      {feedback && <div className={`alert text-sm ${feedback.kind === 'error' ? 'alert-error' : 'alert-info'}`} role={feedback.kind === 'error' ? 'alert' : 'status'} aria-live={feedback.kind === 'error' ? 'assertive' : 'polite'}>{feedback.message}</div>}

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
            <label htmlFor="export-target-content" className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
              Target Content
            </label>
            <select
              id="export-target-content"
              value={targetContent}
              onChange={(e) => setTargetContent(e.target.value as TargetContent)}
              className="select select-bordered select-sm w-full"
            >
              {TARGET_CONTENTS.map((tc) => (
                <option key={tc} value={tc}>{TARGET_CONTENT_LABELS[tc]}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="export-custom-target" className="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
              Custom Target Context (Optional)
            </label>
            <input
              id="export-custom-target"
              type="text"
              value={customTargetContext}
              onChange={(e) => setCustomTargetContext(e.target.value)}
              placeholder="e.g. NM200 Water FA, Siete 4m burst, EX+ 0-button"
              className="input input-bordered input-sm w-full text-sm"
            />
          </div>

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

          <button type="button" onClick={handleGenerate} disabled={loading} aria-busy={loading} className="btn btn-primary w-full">
            <Bot aria-hidden="true" className="size-4" />
            {loading ? 'Building Prompt...' : 'Generate AI Prompt'}
          </button>
          </div>
        </section>

        <section className="app-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div><p className="app-eyebrow">Private output · JSON schema 2.2.0</p><h2 className="mt-1 text-lg font-semibold">Generated prompt</h2></div>
            {generatedPrompt && (
              <div className="flex gap-2">
                <button type="button" onClick={() => void handleCopy()} disabled={copying || outputUnavailable} className="btn btn-sm btn-outline">
                  <ClipboardCopy aria-hidden="true" className="size-4" /> {copying ? 'Copying...' : 'Copy Prompt'}
                </button>
                <button type="button" onClick={handleDownload} disabled={outputUnavailable} className="btn btn-sm btn-secondary">
                  <Download aria-hidden="true" className="size-4" /> Download
                </button>
              </div>
            )}
          </div>

          {stale && <p role="status" className="alert alert-warning text-sm">{staleMessage}</p>}
          {generatedPrompt ? (
            <textarea
              readOnly
              value={generatedPrompt}
              aria-label="Generated prompt output"
              aria-describedby="export-schema-note"
              className="textarea export-output h-[34rem] w-full resize-none rounded-none border-0 bg-muted/35 p-5 font-mono focus:outline-none"
            />
          ) : (
            <div className="grid min-h-[34rem] place-items-center p-8 text-center text-base-content/50"><div><FileJson2 aria-hidden="true" className="mx-auto size-9" /><p className="mt-3 font-medium text-base-content/70">No prompt generated yet.</p><p className="mt-1 max-w-sm text-sm">Choose a scope and detail level, then generate a private schema 2.2.0 export.</p></div>
            </div>
          )}
          <p id="export-schema-note" className="border-t border-border px-5 py-3 text-xs text-base-content/55">Schema 2.2.0 remains the authoritative roster export contract. Private account data is fetched only when you generate the prompt.</p>
        </section>
      </div>
    </div>
  );
}
