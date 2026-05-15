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

<div class="mx-auto max-w-6xl space-y-6 text-base-content">
  <header class="space-y-4">
    <div>
      <h1 class="text-3xl font-semibold tracking-normal">Recurring Tasks</h1>
      <p class="mt-2 max-w-3xl text-sm text-base-content/70">Track GBF chores by reset window, keep optional work optional, and expose the current state to roster exports.</p>
    </div>
    <div class="grid gap-3 sm:grid-cols-3">
      {#each frequencies as frequency}
        <button class="card bg-base-100 border p-4 text-left transition hover:border-primary cursor-pointer {activeFrequency === frequency ? 'border-primary shadow-sm bg-base-200/30' : 'border-base-200 shadow-sm'}" on:click={() => changeFrequency(frequency)}>
          <span class="block text-xs font-medium uppercase text-base-content/60">{frequency}</span>
          <span class="mt-1 block text-lg font-semibold">{counts[frequency].complete}/{counts[frequency].total} complete</span>
        </button>
      {/each}
    </div>
  </header>

  <section class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div class="inline-flex w-full flex-wrap gap-1 sm:w-auto p-1 bg-base-200/50 rounded-lg">
      {#each frequencies as frequency}
        <button class="btn btn-sm capitalize {activeFrequency === frequency ? 'btn-neutral' : 'btn-ghost'}" on:click={() => changeFrequency(frequency)}>{frequency}</button>
      {/each}
    </div>
    <label class="flex items-center gap-2 text-sm text-base-content/70 cursor-pointer">
      <input type="checkbox" bind:checked={hideDisabled} class="checkbox checkbox-sm" />
      Hide disabled tasks
    </label>
  </section>

  <section class="card bg-base-100 border border-base-200 shadow-sm p-4">
    <div class="flex items-center justify-between gap-3">
      <div>
        <h2 class="text-base font-semibold text-base-content">Remaining High Priority</h2>
        <p class="text-sm text-base-content/70">Current period: {activeFrequency}</p>
      </div>
      <span class="badge badge-neutral text-xs font-semibold uppercase">{remainingHighPriorityTasks.length} remaining</span>
    </div>

    {#if remainingHighPriorityTasks.length > 0}
      <ul class="mt-4 space-y-2">
        {#each remainingHighPriorityTasks as task (task.id)}
          <li class="rounded-lg border border-base-200 bg-base-200/20 px-3 py-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-medium text-base-content">{task.title}</span>
              <span class="badge badge-outline text-xs">{task.category}</span>
              {#if task.minRank}
                <span class="badge badge-warning badge-outline text-xs">Rank {task.minRank}+</span>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="mt-4 text-sm text-success font-medium">No high-priority tasks remaining.</p>
    {/if}
  </section>

  <section class="space-y-3">
    {#each visibleTasks as task}
      <article data-task-title={task.title} class="card bg-base-100 border border-base-200 shadow-sm p-4">
        <div class="flex flex-col gap-4 md:flex-row md:items-start">
          <button aria-label={`Toggle ${task.title}`} class="btn btn-square btn-sm {task.status.is_completed ? 'btn-success' : 'btn-outline'}" on:click={() => toggleComplete(task)}>
            {task.status.is_completed ? 'OK' : ''}
          </button>
          <div class="min-w-0 flex-1 space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-base font-semibold text-base-content">{task.title}</h2>
              <span class="badge badge-neutral text-xs">{task.effective_priority}</span>
              <span class="badge badge-info badge-outline text-xs">{task.category}</span>
              {#if task.minRank}
                <span class="badge badge-warning badge-outline text-xs">Rank {task.minRank}+</span>
              {/if}
              {#if !task.is_enabled}
                <span class="badge badge-error badge-outline text-xs">Disabled</span>
              {/if}
              {#if task.status.skipped}
                <span class="badge badge-outline text-xs opacity-70">Skipped</span>
              {/if}
            </div>
            <p class="text-sm text-base-content/70">{task.description}</p>
            {#if task.custom_notes}
              <p class="text-sm text-base-content/80">Notes: {task.custom_notes}</p>
            {/if}
            {#if task.status.skip_reason}
              <p class="text-sm text-base-content/60">Skip reason: {task.status.skip_reason}</p>
            {/if}
          </div>
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-outline btn-sm" on:click={() => skip(task)}>Skip</button>
            <button class="btn btn-outline btn-sm" on:click={() => openCustomize(task)}>Customize</button>
            <button class="btn btn-outline btn-sm" on:click={() => toggleEnabled(task)}>{task.is_enabled ? 'Disable' : 'Enable'}</button>
          </div>
        </div>
        {#if editingTaskId === task.id}
          <div class="mt-4 grid gap-3 border-t border-base-200 pt-4 md:grid-cols-[180px_1fr_auto]">
            <select bind:value={draftPriority} class="select select-bordered select-sm w-full">
              <option value="high">high</option>
              <option value="medium">medium</option>
              <option value="low">low</option>
              <option value="optional">optional</option>
            </select>
            <input bind:value={draftNotes} class="input input-bordered input-sm w-full" placeholder="Custom notes" />
            <button class="btn btn-primary btn-sm" on:click={() => saveCustomization(task)}>Save</button>
          </div>
        {/if}
      </article>
    {:else}
      <div class="border border-dashed border-base-300 bg-base-100 rounded-lg p-8 text-sm text-base-content/60">No visible tasks for this section.</div>
    {/each}
  </section>
</div>
