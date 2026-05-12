<script lang="ts">
  import type { PageData } from './$types';
  import { apiFetch } from '$lib/api';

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

<div class="mx-auto max-w-6xl space-y-6 text-slate-900">
  <header class="space-y-4">
    <div>
      <h1 class="text-3xl font-semibold tracking-normal">Recurring Tasks</h1>
      <p class="mt-2 max-w-3xl text-sm text-slate-600">Track GBF chores by reset window, keep optional work optional, and expose the current state to roster exports.</p>
    </div>
    <div class="grid gap-3 sm:grid-cols-3">
      {#each frequencies as frequency}
        <button class="rounded-md border px-4 py-3 text-left transition {activeFrequency === frequency ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-white hover:border-slate-300'}" on:click={() => changeFrequency(frequency)}>
          <span class="block text-xs font-medium uppercase text-slate-500">{frequency}</span>
          <span class="mt-1 block text-lg font-semibold">{counts[frequency].complete}/{counts[frequency].total} complete</span>
        </button>
      {/each}
    </div>
  </header>

  <section class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div class="inline-flex w-full flex-wrap rounded-md border border-slate-200 bg-white p-1 sm:w-auto">
      {#each frequencies as frequency}
        <button class="rounded px-3 py-2 text-sm capitalize {activeFrequency === frequency ? 'bg-slate-900 text-white' : 'text-slate-600'}" on:click={() => changeFrequency(frequency)}>{frequency}</button>
      {/each}
    </div>
    <label class="flex items-center gap-2 text-sm text-slate-600">
      <input type="checkbox" bind:checked={hideDisabled} class="h-4 w-4 rounded border-slate-300" />
      Hide disabled tasks
    </label>
  </section>

  <section class="rounded-md border border-slate-200 bg-white p-4">
    <div class="flex items-center justify-between gap-3">
      <div>
        <h2 class="text-base font-semibold text-slate-900">Remaining High Priority</h2>
        <p class="text-sm text-slate-600">Current period: {activeFrequency}</p>
      </div>
      <span class="rounded bg-slate-100 px-2 py-1 text-xs font-semibold uppercase text-slate-600">{remainingHighPriorityTasks.length} remaining</span>
    </div>

    {#if remainingHighPriorityTasks.length > 0}
      <ul class="mt-4 space-y-2">
        {#each remainingHighPriorityTasks as task (task.id)}
          <li class="rounded border border-slate-200 bg-slate-50 px-3 py-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-medium text-slate-900">{task.title}</span>
              <span class="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{task.category}</span>
              {#if task.minRank}
                <span class="rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">Rank {task.minRank}+</span>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="mt-4 text-sm text-slate-600">No high-priority tasks remaining.</p>
    {/if}
  </section>

  <section class="space-y-3">
    {#each visibleTasks as task}
      <article data-task-title={task.title} class="rounded-md border border-slate-200 bg-white p-4">
        <div class="flex flex-col gap-4 md:flex-row md:items-start">
          <button aria-label={`Toggle ${task.title}`} class="mt-1 h-6 w-6 rounded border text-sm {task.status.is_completed ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300'}" on:click={() => toggleComplete(task)}>
            {task.status.is_completed ? 'OK' : ''}
          </button>
          <div class="min-w-0 flex-1 space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-base font-semibold">{task.title}</h2>
              <span class="rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">{task.effective_priority}</span>
              <span class="rounded bg-cyan-50 px-2 py-1 text-xs font-medium text-cyan-800">{task.category}</span>
              {#if task.minRank}
                <span class="rounded bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">Rank {task.minRank}+</span>
              {/if}
              {#if !task.is_enabled}
                <span class="rounded bg-rose-50 px-2 py-1 text-xs font-medium text-rose-700">Disabled</span>
              {/if}
              {#if task.status.skipped}
                <span class="rounded bg-violet-50 px-2 py-1 text-xs font-medium text-violet-700">Skipped</span>
              {/if}
            </div>
            <p class="text-sm text-slate-600">{task.description}</p>
            {#if task.custom_notes}
              <p class="text-sm text-slate-700">Notes: {task.custom_notes}</p>
            {/if}
            {#if task.status.skip_reason}
              <p class="text-sm text-slate-500">Skip reason: {task.status.skip_reason}</p>
            {/if}
          </div>
          <div class="flex flex-wrap gap-2">
            <button class="inline-flex min-h-10 items-center justify-center rounded border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50" on:click={() => skip(task)}>Skip</button>
            <button class="inline-flex min-h-10 items-center justify-center rounded border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50" on:click={() => openCustomize(task)}>Customize</button>
            <button class="inline-flex min-h-10 items-center justify-center rounded border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50" on:click={() => toggleEnabled(task)}>{task.is_enabled ? 'Disable' : 'Enable'}</button>
          </div>
        </div>
        {#if editingTaskId === task.id}
          <div class="mt-4 grid gap-3 border-t border-slate-100 pt-4 md:grid-cols-[180px_1fr_auto]">
            <select bind:value={draftPriority} class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="high">high</option>
              <option value="medium">medium</option>
              <option value="low">low</option>
              <option value="optional">optional</option>
            </select>
            <input bind:value={draftNotes} class="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="Custom notes" />
            <button class="inline-flex min-h-11 items-center justify-center rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white" on:click={() => saveCustomization(task)}>Save</button>
          </div>
        {/if}
      </article>
    {:else}
      <div class="rounded-md border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-600">No visible tasks for this section.</div>
    {/each}
  </section>
</div>
