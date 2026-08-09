<script lang="ts">
	import { onMount } from 'svelte';
	import { getJstResetMs, formatTimeRemaining } from '$lib/gbf-event-calculator';

	let dailyText = $state('00h 00m');
	let weeklyText = $state('00h 00m');

	function updateTimers() {
		const { dailyMs, weeklyMs } = getJstResetMs();
		dailyText = formatTimeRemaining(dailyMs);
		weeklyText = formatTimeRemaining(weeklyMs);
	}

	onMount(() => {
		updateTimers();
		const interval = setInterval(updateTimers, 30_000);
		return () => clearInterval(interval);
	});
</script>

<div class="flex flex-wrap items-center gap-3 text-xs font-mono">
	<div class="badge badge-outline badge-primary gap-1 py-3 px-3">
		<span class="font-sans font-semibold">Daily Reset (05:00 JST):</span>
		<span class="font-bold">{dailyText}</span>
	</div>

	<div class="badge badge-outline badge-secondary gap-1 py-3 px-3">
		<span class="font-sans font-semibold">Weekly Reset:</span>
		<span class="font-bold">{weeklyText}</span>
	</div>
</div>
