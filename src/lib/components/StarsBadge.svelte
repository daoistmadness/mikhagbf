<script lang="ts">
	export let stars: number | null | undefined;
	export let label: string = '';
	let className: string = '';
	export { className as class };

	$: starText = (() => {
		if (stars === null || stars === undefined) return '';
		const s = Math.max(0, Math.min(5, Math.floor(stars)));
		return `${s}★`;
	})();
</script>

{#if stars !== null && stars !== undefined}
	<span class="badge badge-primary badge-outline font-bold {className}" aria-label={label || `${stars} stars`}>
		{starText}
	</span>
{/if}
