<script lang="ts">
  import type { PageData } from './$types';
  import { apiFetch } from '$lib/api';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';

  type Frequency = 'daily' | 'weekly' | 'monthly';
  type Priority = 'high' | 'medium' | 'low' | 'optional';
  type Task = {
    id: number;
    title: string;
    description: string;
    frequency: Frequency;
    category: string;
    priority: Priority;
    effective_priority: Priority;
    minRank: number | null;
    period_key: string;
    is_enabled: boolean;
    custom_notes: string | null;
    status: { is_completed: boolean; skipped: boolean; skip_reason: string | null };
  };
  const frequencies: Frequency[] = ['daily', 'weekly', 'monthly'];

  export let data: PageData;
  let tasks = data.tasks as Task[];
  let activeFrequency: Frequency = 'daily';
  let hideDisabled = true;
  let editingTaskId: number | null = null;
  let draftNotes = '';
  let draftPriority: Priority = 'medium';

  $: visibleTasks = tasks.filter((task) => task.frequency === activeFrequency && (!hideDisabled || task.is_enabled));
  $: remainingHighPriorityTasks = tasks.filter((task) => task.frequency === activeFrequency && task.is_enabled && !task.status.is_completed && task.effective_priority === 'high');
  $: counts = frequencies.reduce((acc, frequency) => {
    const relevant = tasks.filter((task) => task.frequency === frequency && task.is_enabled);
    acc[frequency] = { complete: relevant.filter((task) => task.status.is_completed).length, total: relevant.length };
    return acc;
  }, {} as Record<Frequency, { complete: number; total: number }>);

  function patchTask(id: number, updater: (task: Task) => Task) {
    tasks = tasks.map((task) => task.id === id ? updater(task) : task);
  }

  function changeFrequency(frequency: Frequency) {
    activeFrequency = frequency;
  }

  async function toggleComplete(task: Task) {
    const completing = !task.status.is_completed;
    const endpoint = completing ? 'complete' : 'uncomplete';
    await apiFetch(`/api/recurring-tasks/${task.id}/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period_key: task.period_key })
    });
    patchTask(task.id, (current) => ({
      ...current,
      status: { ...current.status, is_completed: completing, skipped: completing ? false : current.status.skipped }
    }));
  }

  async function skip(task: Task) {
    const skipReason = window.prompt('Optional skip reason', task.status.skip_reason ?? '') ?? '';
    await apiFetch(`/api/recurring-tasks/${task.id}/skip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period_key: task.period_key, skip_reason: skipReason })
    });
    patchTask(task.id, (current) => ({
      ...current,
      status: { ...current.status, skipped: true, skip_reason: skipReason || null, is_completed: false }
    }));
  }

  function openCustomize(task: Task) {
    editingTaskId = task.id;
    draftNotes = task.custom_notes ?? '';
    draftPriority = task.effective_priority;
  }

  async function saveCustomization(task: Task, enabled = task.is_enabled) {
    await apiFetch(`/api/recurring-tasks/${task.id}/customize`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_enabled: enabled, custom_priority: draftPriority, custom_notes: draftNotes })
    });
    patchTask(task.id, (current) => ({
      ...current,
      is_enabled: enabled,
      effective_priority: draftPriority,
      custom_notes: draftNotes.trim() || null
    }));
    editingTaskId = null;
  }

  async function toggleEnabled(task: Task) {
    draftNotes = task.custom_notes ?? '';
    draftPriority = task.effective_priority;
    await saveCustomization(task, !task.is_enabled);
  }
</script>

<svelte:head>
	<title>Recurring Tasks | GBF Roster Manager</title>
	<meta name="description" content="Track daily, weekly, and monthly chores, skyscope goals, event completions, and shop trade limits." />
</svelte:head>

<div class="mx-auto max-w-6xl space-y-6 text-base-content">

  <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Recurring Tasks' }]} />
  <header class="space-y-4">
    <div>
      <h1 class="text-3xl font-semibold tracking-normal">Recurring Tasks</h1>
      <p class="mt-2 max-w-3xl text-sm text-base-content/70">Track GBF chores by reset window, keep optional work optional, and expose the current state to roster exports.</p>
    </div>
    <div class="grid gap-2 sm:gap-3 grid-cols-1 sm:grid-cols-3">
      {#each frequencies as frequency}
        <button class="card bg-base-100 border p-3 sm:p-4 text-left transition hover:border-primary active:scale-[0.98] cursor-pointer {activeFrequency === frequency ? 'border-primary shadow-md bg-primary/5' : 'border-base-200 shadow-sm'}" on:click={() => changeFrequency(frequency)} aria-pressed={activeFrequency === frequency}>
          <span class="block text-[10px] font-bold uppercase tracking-wider {activeFrequency === frequency ? 'text-primary' : 'text-base-content/50'}">{frequency}</span>
          <span class="mt-0.5 block text-base sm:text-lg font-bold">{counts[frequency].complete}/{counts[frequency].total} <span class="font-medium text-sm text-base-content/60">done</span></span>
        </button>
      {/each}
    </div>
  </header>

  <section class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div class="inline-flex w-full overflow-x-auto gap-1 p-1 bg-base-200/50 rounded-lg no-scrollbar">
      {#each frequencies as frequency}
        <button class="btn btn-sm flex-1 capitalize {activeFrequency === frequency ? 'btn-neutral' : 'btn-ghost'}" on:click={() => changeFrequency(frequency)} aria-pressed={activeFrequency === frequency}>{frequency}</button>
      {/each}
    </div>
    <label class="flex min-h-11 items-center gap-3 rounded-md px-3 py-1 text-sm font-medium text-base-content/70 cursor-pointer hover:bg-base-200/30 transition-colors">
      <input type="checkbox" bind:checked={hideDisabled} class="checkbox checkbox-sm" />
      Hide disabled
    </label>
  </section>

  <section class="card bg-base-100 border border-base-200 shadow-sm p-3 sm:p-4">
    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-sm font-bold uppercase tracking-wider text-base-content/40">Remaining High Priority</h2>
        <p class="text-xs text-base-content/60 truncate">Current period: {activeFrequency}</p>
      </div>
      <span class="badge badge-error badge-sm font-bold shrink-0">{remainingHighPriorityTasks.length}</span>
    </div>

    {#if remainingHighPriorityTasks.length > 0}
      <ul class="mt-3 space-y-1.5">
        {#each remainingHighPriorityTasks as task (task.id)}
          <li class="rounded-md border border-base-200 bg-base-200/30 px-3 py-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-base-content truncate">{task.title}</span>
              <span class="badge badge-ghost badge-xs h-4 px-1 text-[9px] uppercase font-bold tracking-tighter opacity-70 shrink-0">{task.category}</span>
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="mt-3 text-xs text-success font-bold flex items-center gap-1.5">
        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>
        No high-priority tasks left.
      </p>
    {/if}
  </section>

  <section class="space-y-3">
    {#each visibleTasks as task}
      <article data-task-title={task.title} class="card bg-base-100 border border-base-200 shadow-sm p-3 sm:p-4 active:bg-base-200/20 transition-colors">
        <div class="flex gap-3 md:gap-4 items-start">
          <button aria-label={`Toggle ${task.title}`} class="btn btn-square btn-md md:btn-sm shrink-0 {task.status.is_completed ? 'btn-success' : 'btn-outline border-base-300'}" on:click={() => toggleComplete(task)}>
            {#if task.status.is_completed}
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>
            {/if}
          </button>
          <div class="min-w-0 flex-1 space-y-1.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <h2 class="text-sm sm:text-base font-bold text-base-content leading-tight">{task.title}</h2>
              <div class="flex flex-wrap gap-1">
                <span class="badge badge-neutral badge-xs px-1.5 h-5 uppercase font-bold tracking-wider">{task.effective_priority}</span>
                <span class="badge badge-info badge-outline badge-xs px-1.5 h-5 font-bold">{task.category}</span>
                {#if !task.is_enabled}
                  <span class="badge badge-error badge-outline badge-xs px-1.5 h-5 font-bold">Disabled</span>
                {/if}
                {#if task.status.skipped}
                  <span class="badge badge-ghost badge-xs px-1.5 h-5 font-bold opacity-60">Skipped</span>
                {/if}
              </div>
            </div>
            <p class="text-xs sm:text-sm text-base-content/60 leading-relaxed">{task.description}</p>
            {#if task.custom_notes}
              <div class="rounded bg-base-200/50 p-2 text-xs text-base-content/80 italic">Notes: {task.custom_notes}</div>
            {/if}
            {#if task.status.skip_reason}
              <div class="text-[10px] text-base-content/40 italic">Skip reason: {task.status.skip_reason}</div>
            {/if}
          </div>
        </div>
        <div class="mt-3 flex flex-wrap gap-2 pt-3 border-t border-base-200">
          <button class="btn btn-ghost btn-sm min-h-10 flex-1 font-bold" on:click={() => skip(task)}>Skip</button>
          <button class="btn btn-ghost btn-sm min-h-10 flex-1 font-bold" on:click={() => openCustomize(task)}>Edit</button>
          <button class="btn btn-ghost btn-sm min-h-10 flex-1 font-bold {task.is_enabled ? 'text-error/70' : 'text-success/70'}" on:click={() => toggleEnabled(task)}>{task.is_enabled ? 'Disable' : 'Enable'}</button>
        </div>
        {#if editingTaskId === task.id}
          <div class="mt-4 grid gap-3 border-t border-base-200 pt-4 md:grid-cols-[180px_1fr_auto]">
            <label for="task-priority-{task.id}" class="sr-only">Priority for {task.title}</label>
            <select id="task-priority-{task.id}" bind:value={draftPriority} class="select select-bordered select-sm w-full">
              <option value="high">high</option>
              <option value="medium">medium</option>
              <option value="low">low</option>
              <option value="optional">optional</option>
            </select>
            <label for="task-notes-{task.id}" class="sr-only">Custom notes for {task.title}</label>
            <input id="task-notes-{task.id}" bind:value={draftNotes} class="input input-bordered input-sm w-full" placeholder="Custom notes" />
            <button class="btn btn-primary btn-sm min-h-10" on:click={() => saveCustomization(task)}>Save</button>
          </div>
        {/if}
      </article>
    {:else}
      <div class="card border border-dashed border-base-300 bg-base-100 shadow-sm">
        <div class="card-body items-center p-6 text-center sm:p-8">
          <h2 class="card-title">No visible {activeFrequency} tasks.</h2>
          <p class="max-w-sm text-sm text-base-content/60">{hideDisabled ? 'Disabled tasks are hidden right now.' : 'This period has no tasks configured.'}</p>
          {#if hideDisabled}
            <button class="btn btn-outline btn-sm mt-2 min-h-10" on:click={() => hideDisabled = false}>Show disabled tasks</button>
          {:else}
            <button class="btn btn-outline btn-sm mt-2 min-h-10" on:click={() => changeFrequency('daily')}>View daily tasks</button>
          {/if}
        </div>
      </div>
    {/each}
  </section>
</div>
