import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { CalendarDays, Check, CheckCircle2, CircleSlash2, Clock3, Settings2, Swords } from 'lucide-react';
import { calculateUnFRequirements } from '../lib/gbf-event-calculator';
import { PageHeader } from '../lib/components/page-header';
import { loadRecurringTasksPageData } from '../lib/ssr-loader.functions';

type Frequency = 'daily' | 'weekly' | 'monthly';
type Priority = 'high' | 'medium' | 'low' | 'optional';
type Task = { id: number; title: string; description: string; frequency: Frequency; category: string; effective_priority: Priority; period_key: string; is_enabled: boolean; custom_notes: string | null; status: { is_completed: boolean; skipped: boolean; skip_reason: string | null } };
type TaskAction = 'complete' | 'uncomplete' | 'skip';

async function ensureResponse(response: Response, fallback: string) {
  if (response.ok) return;
  const body = await response.json().catch(() => null) as { error?: string } | null;
  throw new Error(body?.error || fallback);
}

export const Route = createFileRoute('/recurring-tasks')({
  loader: (): Promise<{ data: Task[] }> => loadRecurringTasksPageData(),
  head: () => ({ meta: [{ title: 'Tasks | Mikhagbf' }, { name: 'description', content: 'Track daily, weekly, and monthly Granblue Fantasy recurring tasks.' }] }),
  component: RecurringTasksPage
});

function RecurringTasksPage() {
  const initial = Route.useLoaderData();
  const [tasks, setTasks] = useState(initial.data);
  const [frequency, setFrequency] = useState<Frequency>('daily');
  const [hideDisabled, setHideDisabled] = useState(true);
  const [editing, setEditing] = useState<Task | null>(null);
  const [priority, setPriority] = useState<Priority>('medium');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);
  const [honorM, setHonorM] = useState(1000);
  const [boxes, setBoxes] = useState(45);
  const [tier, setTier] = useState<'NM90' | 'NM95' | 'NM150' | 'NM200'>('NM200');
  const visible = tasks.filter((task) => task.frequency === frequency && (!hideDisabled || task.is_enabled));
  const rowsFor = (value: Frequency) => tasks.filter((task) => task.frequency === value && task.is_enabled);
  const completedFor = (value: Frequency) => rowsFor(value).filter((task) => task.status.is_completed).length;
  const requirements = calculateUnFRequirements({ targetHonor: honorM * 1_000_000, targetBoxes: boxes, preferredNmTier: tier });

  const update = async (task: Task, action: TaskAction) => {
    if (busyTaskId !== null) return;
    const body = action === 'skip' ? { period_key: task.period_key, skip_reason: window.prompt('Optional skip reason', task.status.skip_reason ?? '') ?? '' } : { period_key: task.period_key };
    setBusyTaskId(task.id);
    setError(null);
    setStatus(null);
    try {
      const response = await fetch(`/api/recurring-tasks/${task.id}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      await ensureResponse(response, 'Task status could not be saved.');
      setTasks((rows) => rows.map((row) => row.id === task.id ? { ...row, status: action === 'complete' ? { ...row.status, is_completed: true, skipped: false } : action === 'uncomplete' ? { ...row.status, is_completed: false } : { ...row.status, is_completed: false, skipped: true, skip_reason: body.skip_reason || null } } : row));
      setStatus(action === 'complete' ? 'Task marked done.' : action === 'uncomplete' ? 'Task marked pending.' : 'Task skipped for this period.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Task status could not be saved.');
    } finally {
      setBusyTaskId(null);
    }
  };

  const save = async () => {
    if (!editing || busyTaskId !== null) return;
    setBusyTaskId(editing.id);
    setError(null);
    setStatus(null);
    try {
      const response = await fetch(`/api/recurring-tasks/${editing.id}/customize`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ is_enabled: editing.is_enabled, custom_priority: priority, custom_notes: notes }) });
      await ensureResponse(response, 'Task customization could not be saved.');
      setTasks((rows) => rows.map((row) => row.id === editing.id ? { ...row, is_enabled: editing.is_enabled, effective_priority: priority, custom_notes: notes.trim() || null } : row));
      setEditing(null);
      setStatus('Task customization saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Task customization could not be saved.');
    } finally {
      setBusyTaskId(null);
    }
  };

  return <div className="mx-auto max-w-7xl space-y-6">
    <PageHeader eyebrow="Routine" title="Recurring Tasks" description="Track reset-window chores and estimate Unite and Fight resource requirements." actions={<label className="flex cursor-pointer items-center gap-2 text-sm"><span>Hide disabled</span><input id="hide-disabled-tasks" aria-label="Hide disabled tasks" type="checkbox" className="toggle toggle-primary toggle-sm" checked={hideDisabled} onChange={(event) => setHideDisabled(event.target.checked)} /></label>} />
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {status && <div className="alert alert-success" role="status" aria-live="polite"><CheckCircle2 aria-hidden="true" className="size-4" />{status}</div>}

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Event planning</p><h2 className="mt-2 text-xl font-semibold">Guild War calculator</h2></div><Swords aria-hidden="true" className="size-5 text-primary" /></div><div className="mt-5 grid gap-4 sm:grid-cols-3"><label className="form-control"><span className="label-text text-xs">Honor goal (million)</span><input id="unf-honor-goal" type="number" min="90" className="input input-bordered input-sm mt-1" value={honorM} onChange={(event) => setHonorM(Number(event.target.value) || 0)} /></label><label className="form-control"><span className="label-text text-xs">Target boxes</span><input id="unf-box-goal" type="number" min="1" max="80" className="input input-bordered input-sm mt-1" value={boxes} onChange={(event) => setBoxes(Number(event.target.value) || 0)} /></label><label className="form-control"><span className="label-text text-xs">Nightmare tier</span><select id="unf-tier" className="select select-bordered select-sm mt-1" value={tier} onChange={(event) => setTier(event.target.value as typeof tier)}>{['NM200', 'NM150', 'NM95', 'NM90'].map((value) => <option key={value}>{value}</option>)}</select></label></div></section>
      <section className="grid grid-cols-2 gap-3"><Metric icon={Swords} label="Estimated meat" value={requirements.estimatedMeatRequired} /><Metric icon={CalendarDays} label="Required tokens" value={requirements.totalTokensRequired} /></section>
    </div>

    <section className="grid gap-3 sm:grid-cols-3" aria-label="Task reset windows">{(['daily', 'weekly', 'monthly'] as Frequency[]).map((value) => { const rows = rowsFor(value); const completed = completedFor(value); const percentage = rows.length ? Math.round((completed / rows.length) * 100) : 0; return <button key={value} type="button" className={`app-surface p-4 text-left transition-colors ${frequency === value ? 'border-primary bg-primary/5' : 'hover:border-primary/40'}`} onClick={() => setFrequency(value)} aria-pressed={frequency === value} aria-label={`${value} ${completed}/${rows.length} done`}><div className="flex items-center justify-between"><span className="app-eyebrow">{value}</span><span className="text-xs tabular-nums text-base-content/55">{completed}/{rows.length}</span></div><p className="mt-2 text-lg font-semibold">{percentage}% done</p><progress className="progress progress-primary mt-3 w-full" value={completed} max={Math.max(rows.length, 1)} aria-label={`${completed} of ${rows.length} ${value} tasks completed`} /></button>; })}</section>

    <section className="app-surface overflow-hidden"><header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4"><div><p className="app-eyebrow">{frequency} reset</p><h2 className="mt-1 text-lg font-semibold">Task checklist</h2></div><span className="badge badge-outline">{visible.length} visible</span></header><div className="divide-y divide-border">{visible.map((task) => <article key={task.id} aria-busy={busyTaskId === task.id} className={`p-4 sm:p-5 ${task.status.is_completed ? 'bg-muted/35' : ''}`}><div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start"><div><div className="flex flex-wrap items-center gap-2"><span className={`grid size-6 place-items-center rounded-full border ${task.status.is_completed ? 'border-success bg-success text-success-content' : 'border-border text-base-content/45'}`}>{task.status.is_completed ? <Check aria-hidden="true" className="size-4" /> : <Clock3 aria-hidden="true" className="size-3.5" />}</span><h3 className={`font-semibold ${task.status.is_completed ? 'line-through text-base-content/55' : ''}`}>{task.title}</h3><span className="badge badge-outline badge-sm">{task.category}</span><span className={`badge badge-sm ${task.effective_priority === 'high' ? 'badge-error' : task.effective_priority === 'medium' ? 'badge-warning' : 'badge-ghost'}`}>{task.effective_priority}</span>{task.status.skipped && <span className="badge badge-neutral badge-sm">Skipped</span>}</div><p className="ml-8 mt-1 text-xs leading-5 text-base-content/65">{task.description}</p>{task.custom_notes && <p className="ml-8 mt-1 text-xs italic text-info">Note: {task.custom_notes}</p>}</div><div className="grid grid-cols-3 gap-2 lg:flex"><button type="button" className={`btn btn-sm ${task.status.is_completed ? 'btn-outline btn-success' : 'btn-primary'}`} aria-pressed={task.status.is_completed} disabled={busyTaskId !== null} onClick={() => void update(task, task.status.is_completed ? 'uncomplete' : 'complete')}><Check aria-hidden="true" className="size-4" /> {task.status.is_completed ? 'Done' : 'Mark done'}</button><button type="button" className="btn btn-outline btn-sm" aria-label={`Skip ${task.title}`} disabled={busyTaskId !== null} onClick={() => void update(task, 'skip')}><CircleSlash2 aria-hidden="true" className="size-4" /> Skip</button><button type="button" className="btn btn-ghost btn-sm" aria-label={`Customize ${task.title}`} disabled={busyTaskId !== null} onClick={() => { setError(null); setStatus(null); setEditing(task); setPriority(task.effective_priority); setNotes(task.custom_notes ?? ''); }}><Settings2 aria-hidden="true" className="size-4" /> Customize</button></div></div>{editing?.id === task.id && <form className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-3" onSubmit={(event) => { event.preventDefault(); void save(); }}><label className="form-control" htmlFor={`task-priority-${task.id}`}><span className="label-text text-xs">Priority</span><select id={`task-priority-${task.id}`} disabled={busyTaskId !== null} className="select select-bordered select-sm mt-1" value={priority} onChange={(event) => setPriority(event.target.value as Priority)}>{['high', 'medium', 'low', 'optional'].map((value) => <option key={value}>{value}</option>)}</select></label><label className="form-control" htmlFor={`task-notes-${task.id}`}><span className="label-text text-xs">Custom notes</span><input id={`task-notes-${task.id}`} disabled={busyTaskId !== null} className="input input-bordered input-sm mt-1" value={notes} onChange={(event) => setNotes(event.target.value)} /></label><label className="label cursor-pointer gap-2 self-end" htmlFor={`task-enabled-${task.id}`}><input id={`task-enabled-${task.id}`} disabled={busyTaskId !== null} type="checkbox" className="checkbox checkbox-primary" checked={editing.is_enabled} onChange={(event) => setEditing({ ...editing, is_enabled: event.target.checked })} /><span className="label-text">Enabled</span></label><div className="flex justify-end gap-2 sm:col-span-3"><button type="button" className="btn btn-ghost btn-sm" disabled={busyTaskId !== null} onClick={() => setEditing(null)}>Cancel</button><button type="submit" className="btn btn-primary btn-sm" disabled={busyTaskId !== null}>{busyTaskId === task.id ? 'Saving…' : 'Save customization'}</button></div></form>}</article>)}{!visible.length && <div className="p-10 text-center"><CalendarDays aria-hidden="true" className="mx-auto size-7 text-base-content/40" /><p className="mt-2 font-medium">No tasks in this reset window.</p><p className="mt-1 text-sm text-base-content/55">Enable a matching task or switch to another frequency.</p></div>}</div></section>
  </div>;
}

function Metric({ icon: Icon, label, value }: { icon: typeof Swords; label: string; value: number }) {
  return <article className="app-surface p-4"><Icon aria-hidden="true" className="size-5 text-primary" /><p className="mt-4 text-2xl font-semibold tabular-nums">{value.toLocaleString()}</p><p className="mt-1 text-xs text-base-content/60">{label}</p></article>;
}
