<script lang="ts">
  import type { PageData } from './$types';
  import { apiFetch } from '$lib/api';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import ResetCountdown from '$lib/components/ResetCountdown.svelte';
  import UniteAndFightCalculator from '$lib/components/UniteAndFightCalculator.svelte';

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
  let showCalculator = false;
  let proSkipLoading = false;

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

  async function completeAllProSkips() {
    proSkipLoading = true;
    const proTasks = tasks.filter((task) => task.frequency === 'daily' && task.category === 'pro_skip' && task.is_enabled && !task.status.is_completed);
    for (const task of proTasks) {
      await toggleComplete(task);
    }
    proSkipLoading = false;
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
	<title>Tasks | Mikhagbf</title>
	<meta
		name="description"
		content="Track daily, weekly, and monthly GBF farming tasks."
	/>
</svelte:head>

<div class="mx-auto max-w-6xl space-y-6 text-base-content">

  <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Recurring Tasks' }]} />
  <header class="space-y-4">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 class="text-3xl font-semibold tracking-normal">Recurring Tasks & Guild War Routine</h1>
        <p class="mt-2 max-w-3xl text-sm text-base-content/70">Track GBF chores by reset window, calculate Guild War meat & box targets, and complete Pro Skips in one click.</p>
      </div>
      <ResetCountdown />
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

  <div class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-base-200/50 p-4 rounded-xl border border-base-300">
    <div class="flex items-center gap-3">
      <button
        class="btn btn-sm btn-outline btn-secondary"
        on:click={() => (showCalculator = !showCalculator)}
      >
        <span>⚔️</span> {showCalculator ? 'Hide Guild War Calculator' : 'Show Guild War Calculator'}
      </button>
    </div>

    { #if activeFrequency === 'daily' }
      <button
        class="btn btn-sm btn-primary"
        disabled={proSkipLoading}
        on:click={completeAllProSkips}
      >
        <span>⚡</span> {proSkipLoading ? 'Completing Pro Skips...' : 'Complete All Pro Skips'}
      </button>
    { /if }
  </div>

  { #if showCalculator }
    <UniteAndFightCalculator />
  { /if }

  <section class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div class="inline-flex w-full overflow-x-auto gap-1 p-1 bg-base-200/50 rounded-lg no-scrollbar">
      {#each frequencies as frequency}
        <button class="btn btn-sm text-xs capitalize {activeFrequency === frequency ? 'btn-primary' : 'btn-ghost'}" on:click={() => changeFrequency(frequency)}>
          {frequency} ({counts[frequency].complete}/{counts[frequency].total})
        </button>
      {/each}
    </div>

    <div class="flex items-center gap-2 self-end sm:self-auto">
      <label class="label cursor-pointer gap-2 py-0">
        <span class="label-text text-xs text-base-content/70">Hide Disabled</span>
        <input type="checkbox" bind:checked={hideDisabled} class="toggle toggle-primary toggle-xs" />
      </label>
    </div>
  </section>

  {#if remainingHighPriorityTasks.length > 0}
    <div class="alert alert-warning shadow-sm py-2 px-3 text-xs">
      <span>⚠️ <strong>{remainingHighPriorityTasks.length} high priority</strong> {activeFrequency} task(s) remaining.</span>
    </div>
  {/if}

  <div class="space-y-3">
    {#each visibleTasks as task (task.id)}
      <div class="card bg-base-100 border border-base-200 p-4 shadow-sm transition hover:border-base-300 {task.status.is_completed ? 'opacity-60 bg-base-200/30' : ''}">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="space-y-1">
            <div class="flex items-center gap-2 flex-wrap">
              <h3 class="font-semibold text-base {task.status.is_completed ? 'line-through' : ''}">{task.title}</h3>
              <span class="badge badge-sm badge-outline uppercase text-[10px]">{task.category}</span>
              <span class="badge badge-sm uppercase text-[10px] {task.effective_priority === 'high' ? 'badge-error' : task.effective_priority === 'medium' ? 'badge-warning' : 'badge-ghost'}">{task.effective_priority}</span>
              {#if task.status.skipped}
                <span class="badge badge-sm badge-neutral text-[10px]">Skipped</span>
              {/if}
            </div>
            <p class="text-xs text-base-content/70">{task.description}</p>
            {#if task.custom_notes}
              <p class="text-xs text-info italic">Note: {task.custom_notes}</p>
            {/if}
          </div>

          <div class="flex items-center gap-2 self-end sm:self-auto">
            <button class="btn btn-sm {task.status.is_completed ? 'btn-outline btn-success' : 'btn-primary'}" on:click={() => toggleComplete(task)}>
              {task.status.is_completed ? 'Done ✓' : 'Mark Done'}
            </button>
            <button class="btn btn-sm btn-ghost btn-square text-xs" on:click={() => skip(task)} title="Skip task">
              ⏭️
            </button>
            <button class="btn btn-sm btn-ghost btn-square text-xs" on:click={() => openCustomize(task)} title="Customize task">
              ⚙️
            </button>
          </div>
        </div>

        {#if editingTaskId === task.id}
          <div class="mt-4 pt-4 border-t border-base-200 space-y-3">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-base-content/70 mb-1">Priority</label>
                <select bind:value={draftPriority} class="select select-bordered select-sm w-full text-xs">
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                  <option value="optional">Optional</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-medium text-base-content/70 mb-1">Custom Notes</label>
                <input type="text" bind:value={draftNotes} placeholder="Add custom notes..." class="input input-bordered input-sm w-full text-xs" />
              </div>
            </div>
            <div class="flex justify-end gap-2">
              <button class="btn btn-xs btn-ghost" on:click={() => (editingTaskId = null)}>Cancel</button>
              <button class="btn btn-xs btn-primary" on:click={() => saveCustomization(task)}>Save</button>
            </div>
          </div>
        {/if}
      </div>
    {:else}
      <div class="p-8 text-center text-sm text-base-content/60 bg-base-200/50 rounded-xl border border-dashed border-base-300">
        No tasks found for this reset window.
      </div>
    {/each}
  </div>

</div>
