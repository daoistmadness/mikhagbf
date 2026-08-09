<script lang="ts">
	export let element: string | null | undefined;
	let className: string = '';
	export { className as class };

	$: displayElement = element?.trim() || 'Unknown';
</script>

<span class="badge badge-outline font-semibold uppercase tracking-wider text-[10px] {className}">
	{displayElement}
</span>
