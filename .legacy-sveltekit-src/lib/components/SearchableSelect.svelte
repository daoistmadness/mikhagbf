<script lang="ts">
	import { tick } from 'svelte';

	type SelectValue = string | number | null;

	export type SearchableSelectOption = {
		value: string | number;
		label: string;
		description?: string;
		disabled?: boolean;
	};

	type Props = {
		options: SearchableSelectOption[];
		value?: SelectValue;
		placeholder?: string;
		searchPlaceholder?: string;
		clearable?: boolean;
		disabled?: boolean;
		id?: string;
		name?: string;
		ariaLabel?: string;
		class?: string;
		onSelect?: (value: SelectValue, option: SearchableSelectOption | null) => void;
	};

	let {
		options,
		value = $bindable<SelectValue>(null),
		placeholder = 'Select...',
		searchPlaceholder = 'Search...',
		clearable = false,
		disabled = false,
		id,
		name,
		ariaLabel,
		class: className = '',
		onSelect
	}: Props = $props();

	const instanceId = $props.id();
	let controlId = $derived(id ?? `searchable-select-${instanceId}`);
	let listboxId = $derived(`${controlId}-listbox`);
	let searchInputId = $derived(`${controlId}-search`);

	let root: HTMLDivElement | null = null;
	let triggerButton = $state<HTMLButtonElement | null>(null);
	let searchInput = $state<HTMLInputElement | null>(null);
	let open = $state(false);
	let query = $state('');
	let highlightedIndex = $state(-1);

	let selectedOption = $derived.by(() => options.find((option) => sameValue(option.value, value)) ?? null);
	let filteredOptions = $derived.by(() => {
		const term = query.trim().toLowerCase();
		if (!term) return options;

		return options.filter((option) => {
			const haystack = `${option.label} ${option.description ?? ''}`.toLowerCase();
			return haystack.includes(term);
		});
	});

	function sameValue(a: string | number | null, b: string | number | null) {
		if (a === null || b === null) return a === b;
		return String(a) === String(b);
	}

	function firstEnabledIndex(list = filteredOptions) {
		return list.findIndex((option) => !option.disabled);
	}

	function findNextEnabledIndex(direction: 1 | -1) {
		const list = filteredOptions;
		if (list.length === 0) return -1;

		let index = highlightedIndex;
		for (let attempts = 0; attempts < list.length; attempts += 1) {
			index = (index + direction + list.length) % list.length;
			if (!list[index]?.disabled) return index;
		}
		return -1;
	}

	function optionId(index: number) {
		return `${listboxId}-option-${index}`;
	}

	async function openMenu() {
		if (disabled) return;
		open = true;
		query = '';
		highlightedIndex = firstEnabledIndex(options);
		await tick();
		searchInput?.focus();
	}

	function closeMenu() {
		open = false;
		highlightedIndex = -1;
		query = '';
	}

	async function toggleMenu() {
		if (open) {
			closeMenu();
			return;
		}

		await openMenu();
	}

	function selectOption(option: SearchableSelectOption) {
		if (option.disabled) return;
		value = option.value;
		open = false;
		query = '';
		highlightedIndex = -1;
		onSelect?.(option.value, option);
		void tick().then(() => triggerButton?.focus());
	}

	async function clearSelection() {
		if (disabled) return;
		value = null;
		open = true;
		query = '';
		highlightedIndex = firstEnabledIndex(options);
		onSelect?.(null, null);
		await tick();
		searchInput?.focus();
	}

	function handleTriggerKeydown(event: KeyboardEvent) {
		if (disabled) return;
		if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			void openMenu();
		}
	}

	function handleSearchInput() {
		highlightedIndex = firstEnabledIndex(filteredOptions);
	}

	function handleSearchKeydown(event: KeyboardEvent) {
		if (disabled) return;

		if (event.key === 'ArrowDown') {
			event.preventDefault();
			open = true;
			const nextIndex = highlightedIndex === -1 ? firstEnabledIndex(filteredOptions) : findNextEnabledIndex(1);
			highlightedIndex = nextIndex;
			return;
		}

		if (event.key === 'ArrowUp') {
			event.preventDefault();
			open = true;
			const nextIndex = highlightedIndex === -1 ? filteredOptions.length - 1 : findNextEnabledIndex(-1);
			highlightedIndex = nextIndex;
			return;
		}

		if (event.key === 'Enter') {
			event.preventDefault();
			const option = filteredOptions[highlightedIndex] ?? filteredOptions.find((item) => !item.disabled) ?? null;
			if (option) selectOption(option);
			return;
		}

		if (event.key === 'Escape') {
			event.preventDefault();
			closeMenu();
			triggerButton?.focus();
		}
	}

	function handleDocumentClick(event: MouseEvent) {
		if (!open || !root) return;
		if (!root.contains(event.target as Node)) {
			closeMenu();
		}
	}
</script>

<svelte:document onclick={handleDocumentClick} />

<div bind:this={root} class={`relative w-full min-w-0 ${className}`} data-searchable-select={controlId}>
	{#if name}
		<input type="hidden" {name} value={selectedOption?.value ?? ''} />
	{/if}

	<button
		bind:this={triggerButton}
		type="button"
		id={controlId}
		class="input input-bordered flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm text-base-content transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-base-200 disabled:text-base-content/40"
		aria-label={ariaLabel ?? placeholder}
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-controls={open ? listboxId : undefined}
		aria-describedby={selectedOption?.description ? `${controlId}-description` : undefined}
		disabled={disabled}
		onclick={toggleMenu}
		onkeydown={handleTriggerKeydown}
	>
		<span class="min-w-0 flex-1 break-words whitespace-normal">
			{selectedOption?.label ?? placeholder}
		</span>
		<span class="shrink-0 text-base-content/40" aria-hidden="true">▾</span>
	</button>

	{#if open}
		<div class="absolute left-0 top-full z-30 mt-2 w-full rounded-lg border border-base-200 bg-base-100 shadow-xl">
			<div class="space-y-2 p-2">
				<input
					bind:this={searchInput}
					bind:value={query}
					id={searchInputId}
					type="text"
					class="input input-bordered input-sm min-h-10 w-full"
					placeholder={searchPlaceholder}
					aria-label={ariaLabel ? `${ariaLabel} search` : searchPlaceholder}
					aria-controls={listboxId}
					aria-activedescendant={highlightedIndex >= 0 ? optionId(highlightedIndex) : undefined}
					oninput={handleSearchInput}
					onkeydown={handleSearchKeydown}
				/>

		{#if clearable && value !== null}
					<button
						type="button"
						class="btn btn-ghost btn-sm min-h-10 w-full justify-start font-medium text-base-content/70"
						aria-label={`Clear ${ariaLabel ?? placeholder}`}
						onclick={clearSelection}
					>
						Clear selection
					</button>
				{/if}

				<div id={listboxId} role="listbox" aria-labelledby={controlId} class="max-h-[min(18rem,45vh)] overflow-y-auto">
					{#if filteredOptions.length > 0}
						{#each filteredOptions as option, index (String(option.value))}
							<button
								type="button"
								id={optionId(index)}
								role="option"
								aria-selected={sameValue(option.value, value)}
								class={`flex min-h-11 w-full flex-col items-start gap-0.5 rounded px-3 py-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
									index === highlightedIndex ? 'bg-primary/10 text-primary' : 'hover:bg-base-200 text-base-content'
								} ${option.disabled ? 'cursor-not-allowed opacity-50' : ''}`}
								disabled={option.disabled}
								onmouseenter={() => (highlightedIndex = index)}
								onclick={() => selectOption(option)}
							>
								<span class="w-full break-words whitespace-normal text-sm font-medium">{option.label}</span>
								{#if option.description}
									<span class="w-full break-words whitespace-normal text-xs leading-5 opacity-70">{option.description}</span>
								{/if}
							</button>
						{/each}
					{:else}
						<div class="rounded px-3 py-3 text-sm text-base-content/60">No results</div>
					{/if}
				</div>
			</div>
		</div>
	{/if}
	{#if selectedOption?.description}
		<p id={`${controlId}-description`} class="sr-only">{selectedOption.description}</p>
	{/if}
</div>
