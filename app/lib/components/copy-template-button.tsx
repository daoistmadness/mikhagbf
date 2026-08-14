import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CopyTemplateButton({ value }: { value: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="btn btn-primary btn-sm" onClick={copy}>
        {status === 'copied' ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
        {status === 'copied' ? 'Copied template' : 'Copy Markdown template'}
      </button>
      <p className="text-xs text-muted-foreground" role={status === 'error' ? 'alert' : 'status'} aria-live="polite">
        {status === 'error' ? 'Clipboard access was unavailable. Select the template text manually.' : status === 'copied' ? 'The template is ready to paste into a private note.' : 'The preview remains selectable if clipboard access is unavailable.'}
      </p>
    </div>
  );
}
