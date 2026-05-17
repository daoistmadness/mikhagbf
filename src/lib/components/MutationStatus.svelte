<script lang="ts">
	type Status = 'idle' | 'saving' | 'success' | 'error';

	type Props = {
		state: Status;
		message?: string;
		class?: string;
	};

	let { state, message = '', class: className = '' }: Props = $props();

	const variants: Record<Exclude<Status, 'idle'>, { className: string; label: string }> = {
		saving: { className: 'alert-warning', label: 'Saving' },
		success: { className: 'alert-success text-success-content', label: 'Saved' },
		error: { className: 'alert-error text-error-content', label: 'Save failed' }
	};
</script>

{#if state !== 'idle'}
	<div
		class={`alert px-3 py-2 shadow-sm ${variants[state].className} ${className}`}
		role={state === 'error' ? 'alert' : 'status'}
		aria-live={state === 'error' ? 'assertive' : 'polite'}
		aria-atomic="true"
	>
		{#if state === 'saving'}
			<span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
		{:else}
			<span class="text-lg" aria-hidden="true">{state === 'success' ? '✓' : '!'}</span>
		{/if}
		<div class="min-w-0">
			<p class="text-xs font-semibold uppercase tracking-wide">{variants[state].label}</p>
			{#if message}
				<p class="text-sm leading-5">{message}</p>
			{/if}
		</div>
	</div>
{/if}
