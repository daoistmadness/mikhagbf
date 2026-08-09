<svelte:options runes={false} />

<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { apiFetch } from '$lib/api';
	import {
		readResponseError,
		type OperationName,
		type OperationResult
	} from '$lib/backup-operation-result';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';

	const RESTORE_CONFIRMATION = 'RESTORE FULL DATABASE BACKUP';
	const CLEAR_COPY_STATE_CONFIRMATION = 'DELETE ALL ACCOUNT COPY STATE';
	const SEED_DUMMY_DATA_CONFIRMATION = 'SEED DUMMY TEST DATA';
	const BACKUP_TYPE = 'mikhagbf_user_backup';
	const CURRENT_BACKUP_SCHEMA_VERSION = 9;
	const SUPPORTED_BACKUP_SCHEMA_VERSIONS = [CURRENT_BACKUP_SCHEMA_VERSION, 8, 7];

	type TableStatus = {
		name: string;
		columns: string[];
		rows: number;
	};

	type BackupStatus = {
		data: {
			backup_type: string;
			schema_version: number;
			generated_at: string;
			total_rows: number;
			table_counts: Record<string, number>;
			tables: TableStatus[];
		};
	};

	type BackupPayload = {
		meta?: {
			backup_type?: string;
			schema_version?: number;
			generated_at?: string;
		};
		summary?: {
			total_rows?: number;
			table_counts?: Record<string, number>;
		};
		tables?: Record<string, unknown[]>;
	};

	type RestoreResponse = {
		success: boolean;
		restored_at: string;
		backup_generated_at: string;
		table_counts: Record<string, number>;
		total_rows: number;
	};

	let loading = true;
	let error: string | null = null;
	let backupStatus: BackupStatus['data'] | null = null;
	let activeOperation: OperationName | null = null;
	let operationResults: Partial<Record<OperationName, OperationResult>> = {};
	let resultAlert: HTMLDivElement;
	let exporting = false;
	let importing = false;
	let selectedFileName = '';
	let selectedFileSize = 0;
	let selectedBackup: BackupPayload | null = null;
	let selectedBackupText = '';
	let backupError: string | null = null;
	let confirmationText = '';
	let destructiveAccepted = false;
	let fileInput: HTMLInputElement;
	let resetConfirmationText = '';
	let resetAccepted = false;
	let resetting = false;
	let seedConfirmationText = '';
	let seedAccepted = false;
	let seeding = false;
	let lastResetAction: 'clear' | 'seed' | null = null;

	$: sortedTables = backupStatus?.tables ?? [];
	$: visibleOperationResults = Object.values(operationResults).filter(Boolean) as OperationResult[];
	$: selectedBackupType = selectedBackup?.meta?.backup_type ?? '';
	$: selectedBackupCounts = selectedBackup?.summary?.table_counts ?? null;
	$: selectedBackupRows = selectedBackup?.summary?.total_rows ?? countBackupRows(selectedBackup);
	$: selectedBackupGeneratedAt = selectedBackup?.meta?.generated_at ?? '';
	$: selectedBackupSchema = selectedBackup?.meta?.schema_version ?? null;
	$: selectedBackupIsPreviewValid =
		Boolean(selectedBackup) &&
		!backupError &&
		selectedBackupType === BACKUP_TYPE &&
		SUPPORTED_BACKUP_SCHEMA_VERSIONS.includes(selectedBackupSchema ?? 0);
	$: canRestore =
		selectedBackupIsPreviewValid &&
		confirmationText === RESTORE_CONFIRMATION &&
		destructiveAccepted &&
		!importing;
	$: canResetCopyState =
		resetAccepted &&
		resetConfirmationText === CLEAR_COPY_STATE_CONFIRMATION &&
		!resetting &&
		!seeding;
	$: canSeedDummyData =
		seedAccepted &&
		seedConfirmationText === SEED_DUMMY_DATA_CONFIRMATION &&
		!resetting &&
		!seeding;

	onMount(loadStatus);

	function setOperationResult(result: OperationResult, moveFocus = false) {
		operationResults = { ...operationResults, [result.operation]: result };
		if (moveFocus) {
			requestAnimationFrame(() => resultAlert?.focus());
		}
	}

	function clearOperationResult(operation: OperationName) {
		const nextResults = { ...operationResults };
		delete nextResults[operation];
		operationResults = nextResults;
	}

	function buildErrorResult(operation: OperationName, title: string, errorDetails: { message: string; code?: string }): OperationResult {
		return {
			operation,
			kind: 'error',
			title,
			message: errorDetails.message,
			code: errorDetails.code
		};
	}

	async function loadStatus() {
		loading = true;
		error = null;

		try {
			const response = await apiFetch<BackupStatus>('/api/backup/status');
			backupStatus = response.data;
		} catch (err: any) {
			error = err.message || 'Failed to load database status';
		} finally {
			loading = false;
		}
	}

	async function exportBackup() {
		exporting = true;
		activeOperation = 'export';
		setOperationResult({
			operation: 'export',
			kind: 'info',
			title: 'Export in progress',
			message: 'Preparing backup...'
		});

		try {
			const response = await fetch('/api/backup/export');
			if (!response.ok) {
				throw await readResponseError(response);
			}

			const blob = await response.blob();
			const disposition = response.headers.get('content-disposition') ?? '';
			const filename = readFilename(disposition) ?? buildFallbackFilename();
			const downloadUrl = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = downloadUrl;
			link.download = filename;
			document.body.appendChild(link);
			link.click();
			link.remove();
			URL.revokeObjectURL(downloadUrl);
			setOperationResult(
				{
					operation: 'export',
					kind: 'success',
					title: 'Backup downloaded',
					message: `Backup JSON downloaded as ${filename}.`
				},
				true
			);
		} catch (err) {
			setOperationResult(
				buildErrorResult('export', 'Export failed', normalizeError(err, 'Backup export failed.')),
				true
			);
		} finally {
			exporting = false;
			activeOperation = null;
		}
	}

	async function handleFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		selectedBackup = null;
		selectedBackupText = '';
		backupError = null;
		confirmationText = '';
		destructiveAccepted = false;
		clearOperationResult('restore');

		if (!file) {
			selectedFileName = '';
			selectedFileSize = 0;
			return;
		}

		selectedFileName = file.name;
		selectedFileSize = file.size;

		try {
			const text = await file.text();
			const parsed = JSON.parse(text) as BackupPayload;
			selectedBackupText = text;
			selectedBackup = parsed;
			backupError = validateBackupPreview(parsed);
		} catch {
			backupError = 'Selected file is not valid JSON.';
		}
	}

	async function restoreBackup() {
		if (!canRestore || !selectedBackup) return;

		importing = true;
		activeOperation = 'restore';
		setOperationResult({
			operation: 'restore',
			kind: 'info',
			title: 'Restore in progress',
			message: 'Validating and restoring your backup...'
		});

		try {
			const response = await fetch('/api/backup/import', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					confirmation: confirmationText,
					allow_destructive_restore: destructiveAccepted,
					backup: selectedBackup
				})
			});
			if (!response.ok) {
				throw await readResponseError(response);
			}

			const result = await response.json() as RestoreResponse;
			setOperationResult(
				{
					operation: 'restore',
					kind: 'success',
					title: 'Restore complete',
					message: 'Backup restored successfully. Your account data has been replaced with the uploaded backup.',
					details: [
						`Restored ${formatNumber(result.total_rows)} rows.`,
						`Backup generated ${formatDate(result.backup_generated_at)}.`
					]
				},
				true
			);
			clearSelectedBackup();
			await invalidateAll();
			await loadStatus();
		} catch (err) {
			setOperationResult(
				buildErrorResult('restore', 'Restore failed', normalizeError(err, 'Database restore failed.')),
				true
			);
		} finally {
			importing = false;
			activeOperation = null;
		}
	}

	async function runResetAction(action: 'clear' | 'seed') {
		const confirmation = action === 'clear' ? resetConfirmationText : seedConfirmationText;
		if (action === 'clear' && !canResetCopyState) return;
		if (action === 'seed' && !canSeedDummyData) return;
		const operation: OperationName = action === 'clear' ? 'clear' : 'seed';

		if (action === 'clear') {
			resetting = true;
		} else {
			seeding = true;
		}
		activeOperation = operation;
		setOperationResult({
			operation,
			kind: 'info',
			title: 'Update in progress',
			message: 'Updating account...'
		});
		lastResetAction = null;

		try {
			const response = await fetch('/api/backup/reset', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action, confirmation })
			});
			if (!response.ok) {
				throw await readResponseError(response);
			}

			lastResetAction = action;
			if (action === 'clear') {
				resetConfirmationText = '';
				resetAccepted = false;
				setOperationResult(
					{
						operation,
						kind: 'success',
						title: 'Copy-state data cleared',
						message: 'Account copy-state data was cleared. Registry rows were preserved.'
					},
					true
				);
			} else {
				seedConfirmationText = '';
				seedAccepted = false;
				setOperationResult(
					{
						operation,
						kind: 'success',
						title: 'Test data seeded',
						message: 'Wind Omega dummy test data was seeded.'
					},
					true
				);
			}
			await invalidateAll();
			await loadStatus();
		} catch (err) {
			setOperationResult(
				buildErrorResult(operation, action === 'clear' ? 'Clear failed' : 'Seed failed', normalizeError(err, 'Database reset operation failed.')),
				true
			);
		} finally {
			resetting = false;
			seeding = false;
			activeOperation = null;
		}
	}

	function clearSelectedBackup() {
		selectedBackup = null;
		selectedBackupText = '';
		selectedFileName = '';
		selectedFileSize = 0;
		backupError = null;
		confirmationText = '';
		destructiveAccepted = false;
		if (fileInput) fileInput.value = '';
	}

	function countBackupRows(backup: BackupPayload | null) {
		if (!backup?.tables) return 0;
		return Object.values(backup.tables).reduce((total, rows) => total + (Array.isArray(rows) ? rows.length : 0), 0);
	}

	function formatDate(value: string) {
		if (!value) return 'Unknown';
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return value;
		return date.toLocaleString();
	}

	function formatNumber(value: number | null | undefined) {
		return Number(value ?? 0).toLocaleString();
	}

	function formatBytes(value: number) {
		if (!value) return '0 B';
		const units = ['B', 'KB', 'MB', 'GB'];
		let amount = value;
		let unitIndex = 0;
		while (amount >= 1024 && unitIndex < units.length - 1) {
			amount /= 1024;
			unitIndex += 1;
		}
		return `${amount.toLocaleString(undefined, { maximumFractionDigits: amount >= 10 ? 0 : 1 })} ${units[unitIndex]}`;
	}

	function buildFallbackFilename() {
		return `mikhagbf-d1-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
	}

	function readFilename(disposition: string) {
		const match = disposition.match(/filename="([^"]+)"/);
		return match?.[1] ?? null;
	}

	function validateBackupPreview(backup: BackupPayload) {
		if (backup?.meta?.backup_type !== BACKUP_TYPE) {
			return 'This file is not a Mikhagbf full database backup.';
		}
		if (!SUPPORTED_BACKUP_SCHEMA_VERSIONS.includes(backup?.meta?.schema_version ?? 0)) {
			return 'This backup schema version is not supported by this app.';
		}
		if (!backup.tables || typeof backup.tables !== 'object') {
			return 'Backup is missing table data.';
		}
		if (!selectedBackupText.trim()) {
			return 'Backup file is empty.';
		}
		return null;
	}

	function normalizeError(error: unknown, fallback: string) {
		if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
			return {
				message: error.message,
				code: 'code' in error && typeof error.code === 'string' ? error.code : undefined
			};
		}
		return { message: fallback };
	}

	function alertClass(kind: OperationResult['kind']) {
		if (kind === 'error') return 'alert-error';
		if (kind === 'success') return 'alert-success';
		return 'alert-info';
	}
</script>

<svelte:head>
	<title>Backup | Mikhagbf</title>
	<meta
		name="description"
		content="Export and restore your GBF roster database."
	/>
</svelte:head>

<div class="max-w-7xl space-y-6">
	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Database Backup' }]} />

	<PageHeader
		title="Database Backup"
		category="Power-user database tools"
		description="Export and restore the literal D1 database for local Wrangler and production portability. Executing a restore performs a destructive restore that will overwrite current database entirely. This tool is NOT the AI roster export."
	>
		<button slot="actions" type="button" class="btn btn-outline min-h-11 sm:w-auto" on:click={loadStatus} disabled={loading}>
			Refresh Counts
		</button>
	</PageHeader>

	<div aria-live="polite" aria-atomic="true" aria-busy={activeOperation !== null} class="space-y-3">
		{#each visibleOperationResults as result (result.operation)}
			<div
				bind:this={resultAlert}
				class={`alert ${alertClass(result.kind)} items-start text-sm`}
				role={result.kind === 'error' ? 'alert' : 'status'}
				tabindex="-1"
			>
				<div>
					<p class="font-bold">{result.title}</p>
					<p>{result.message}</p>
					{#if result.code}
						<p class="mt-1 font-mono text-xs">Code: {result.code}</p>
					{/if}
					{#if result.details?.length}
						<ul class="mt-2 list-disc space-y-1 pl-5">
							{#each result.details as detail}
								<li>{detail}</li>
							{/each}
						</ul>
					{/if}
				</div>
			</div>
		{/each}
	</div>

	{#if error}
		<div class="alert alert-error items-start text-sm" role="alert">
			<div>
				<p class="font-bold">Database status could not load.</p>
				<p>{error}</p>
			</div>
		</div>
	{/if}

	<section class="grid gap-4 md:grid-cols-3">
		<div class="card border border-base-200 bg-base-100 shadow-sm">
			<div class="card-body gap-2 p-5">
				<p class="text-xs font-bold uppercase tracking-wide text-base-content/40">Rows</p>
				{#if loading}
					<div class="skeleton h-9 w-28"></div>
				{:else}
					<p class="text-3xl font-bold text-base-content">{formatNumber(backupStatus?.total_rows)}</p>
				{/if}
				<p class="text-sm text-base-content/60">Total rows covered by full backup.</p>
			</div>
		</div>
		<div class="card border border-base-200 bg-base-100 shadow-sm">
			<div class="card-body gap-2 p-5">
				<p class="text-xs font-bold uppercase tracking-wide text-base-content/40">Schema</p>
				{#if loading}
					<div class="skeleton h-9 w-20"></div>
				{:else}
					<p class="text-3xl font-bold text-base-content">v{backupStatus?.schema_version ?? 0}</p>
				{/if}
				<p class="text-sm text-base-content/60">Current backup contract. Schema v8 and v7 imports are compatibility-supported.</p>
			</div>
		</div>
		<div class="card border border-base-200 bg-base-100 shadow-sm">
			<div class="card-body gap-2 p-5">
				<p class="text-xs font-bold uppercase tracking-wide text-base-content/40">Checked</p>
				{#if loading}
					<div class="skeleton h-9 w-40"></div>
				{:else}
					<p class="text-base font-bold text-base-content">{formatDate(backupStatus?.generated_at ?? '')}</p>
				{/if}
				<p class="text-sm text-base-content/60">Current environment table snapshot.</p>
			</div>
		</div>
	</section>

	<section class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(22rem,0.8fr)]">
		<div class="card overflow-hidden border border-base-200 bg-base-100 shadow-sm">
			<div class="border-b border-base-200 px-5 py-4">
				<h2 class="text-lg font-bold text-base-content">Current Database Table Counts</h2>
				<p class="mt-1 text-sm text-base-content/60">Every table below is included in the portable backup file.</p>
			</div>
			<div class="overflow-x-auto">
				<table class="table table-zebra table-sm">
					<thead>
						<tr>
							<th>Table</th>
							<th class="text-right">Rows</th>
							<th class="hidden md:table-cell">Columns</th>
						</tr>
					</thead>
					<tbody>
						{#if loading}
							{#each { length: 6 }, index (index)}
								<tr>
									<td><div class="skeleton h-4 w-36"></div></td>
									<td><div class="ml-auto skeleton h-4 w-12"></div></td>
									<td class="hidden md:table-cell"><div class="skeleton h-4 w-64"></div></td>
								</tr>
							{/each}
						{:else}
							{#each sortedTables as table (table.name)}
								<tr>
									<td class="font-mono text-xs font-semibold">{table.name}</td>
									<td class="text-right tabular-nums">{formatNumber(table.rows)}</td>
									<td class="hidden max-w-xl truncate font-mono text-xs text-base-content/60 md:table-cell">
										{table.columns.join(', ')}
									</td>
								</tr>
							{/each}
						{/if}
					</tbody>
				</table>
			</div>
		</div>

		<div class="space-y-6">
			<section class="card border border-base-200 bg-base-100 shadow-sm">
				<div class="card-body gap-4 p-5">
					<div>
						<h2 class="card-title text-lg">Export Full Database Backup</h2>
						<p class="mt-1 text-sm text-base-content/70">
							Generates a <strong class="font-semibold text-primary">Full database backup</strong> downloading raw table data with IDs, copy states, grids, teams, and recurring task state. Note: this file is <strong class="font-semibold text-warning">Not the AI roster export</strong>.
						</p>
						<p class="mt-2 text-sm text-base-content/60">
							Use this before destructive restore, setup resets, starter-account creation, or major manual changes. Schema <strong class="font-semibold">v{CURRENT_BACKUP_SCHEMA_VERSION}</strong> backups include Phase 3B-2 roster QoL fields: favorites, plus marks, weapon skill levels and AX skills, summon sub-aura relevance, and character level, awakening, note, and role-tag fields.
						</p>
					</div>
					<button type="button" class="btn btn-primary min-h-11 w-full" on:click={exportBackup} disabled={exporting || loading}>
						{#if exporting}
							<span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
							Preparing backup...
						{:else}
							Download Backup JSON
						{/if}
					</button>
				</div>
			</section>

			<section class="card border border-error/30 bg-base-100 shadow-sm">
				<div class="card-body gap-4 p-5">
					<div>
						<h2 class="card-title text-lg text-error">Restore Full Database Backup</h2>
						<p class="mt-1 text-sm leading-relaxed text-base-content/70">
							Performing a <strong class="font-semibold text-error">Destructive restore</strong> will completely <strong class="font-semibold text-error">Overwrite current database</strong> contents with the selected <strong class="font-semibold text-primary">Full database backup</strong>. Note that this utility is <strong class="font-semibold text-warning">Not the AI roster export</strong>.
						</p>
						<p class="mt-2 text-sm leading-relaxed text-base-content/60">
							Backup schema <strong class="font-semibold">v{CURRENT_BACKUP_SCHEMA_VERSION}</strong> is current. Older schema <strong class="font-semibold">v8</strong> and <strong class="font-semibold">v7</strong> files are accepted for compatibility, then validated server-side before any destructive restore runs.
						</p>
						<p class="mt-2 text-sm leading-relaxed text-base-content/60">
							Server validation checks backup type, schema version, table set, row columns, scalar JSON values, user scope, exact confirmation phrase, and destructive opt-in.
						</p>
					</div>

					<label class="form-control">
						<span class="label pb-1 text-sm font-semibold">Backup JSON file</span>
						<input
							bind:this={fileInput}
							type="file"
							accept="application/json,.json"
							class="file-input file-input-bordered min-h-11 w-full"
							on:change={handleFileChange}
							disabled={importing}
						/>
					</label>

					{#if selectedBackup}
						<div class="rounded-md border border-base-200 bg-base-200/30 p-3 text-sm">
							<p class="font-semibold text-base-content">{selectedFileName}</p>
							<div class="mt-2 grid gap-2 sm:grid-cols-2">
								<div>
									<p class="text-xs font-bold uppercase tracking-wide text-base-content/40">Size</p>
									<p class="font-semibold">{formatBytes(selectedFileSize)}</p>
								</div>
								<div>
									<p class="text-xs font-bold uppercase tracking-wide text-base-content/40">Backup Type</p>
									<p class="font-mono text-xs font-semibold break-all">{selectedBackupType || 'unknown'}</p>
								</div>
								<div>
									<p class="text-xs font-bold uppercase tracking-wide text-base-content/40">Rows</p>
									<p class="font-semibold">{formatNumber(selectedBackupRows)}</p>
								</div>
								<div>
									<p class="text-xs font-bold uppercase tracking-wide text-base-content/40">Schema</p>
									<p class="font-semibold">v{selectedBackupSchema ?? 'unknown'}</p>
								</div>
								<div>
									<p class="text-xs font-bold uppercase tracking-wide text-base-content/40">Generated</p>
									<p class="font-semibold">{formatDate(selectedBackupGeneratedAt)}</p>
								</div>
							</div>
							{#if selectedBackupCounts}
								<div class="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-3">
									{#each Object.entries(selectedBackupCounts) as [name, count] (name)}
										<div class="flex justify-between gap-2">
											<span class="truncate font-mono text-base-content/60">{name}</span>
											<span class="font-semibold tabular-nums">{formatNumber(count)}</span>
										</div>
									{/each}
								</div>
							{/if}
						</div>
					{/if}

					{#if backupError}
						<div class="alert alert-error items-start text-sm" role="alert">
							<div>
								<p class="font-bold">Backup preview failed</p>
								<p>{backupError}</p>
							</div>
						</div>
					{/if}

					<label class="form-control">
						<span class="label pb-1 text-sm font-semibold">Confirmation phrase</span>
						<span class="mb-2 text-xs text-base-content/60">
							Type <strong class="font-mono text-base-content">{RESTORE_CONFIRMATION}</strong> to enable restore.
						</span>
						<input
							type="text"
							class="input input-bordered min-h-11 font-mono text-sm"
							placeholder={RESTORE_CONFIRMATION}
							bind:value={confirmationText}
							disabled={!selectedBackup || Boolean(backupError) || importing}
						/>
					</label>

					<label class="flex min-h-11 items-start gap-3 rounded-md border border-error/20 bg-error/5 p-3 text-sm">
						<input
							type="checkbox"
							class="checkbox checkbox-error mt-0.5"
							bind:checked={destructiveAccepted}
							disabled={!selectedBackup || Boolean(backupError) || importing}
						/>
						<span class="text-error-content font-medium">
							I understand that performing this <strong class="font-semibold">Destructive restore</strong> will <strong class="font-semibold">Overwrite current database</strong> contents, and that this is a <strong class="font-semibold">Full database backup</strong> operation (<strong class="font-semibold">Not the AI roster export</strong>).
						</span>
					</label>

					<div class="flex flex-col gap-2 sm:flex-row">
						<button type="button" class="btn btn-error min-h-11 flex-1" on:click={restoreBackup} disabled={!canRestore}>
							{#if importing}
								<span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
								Restoring backup...
							{:else}
								Restore Full Database Backup
							{/if}
						</button>
						<button type="button" class="btn btn-outline min-h-11 sm:w-auto" on:click={clearSelectedBackup} disabled={importing}>
							Clear
						</button>
					</div>
				</div>
			</section>
		</div>
	</section>

	<section class="grid gap-6 lg:grid-cols-2">
		<div class="card border border-error/30 bg-base-100 shadow-sm">
			<div class="card-body gap-4 p-5">
				<div>
					<h2 class="card-title text-lg text-error">Clear Copy-State Data</h2>
					<p class="mt-1 text-sm leading-relaxed text-base-content/70">
						Deletes owned weapon and summon copies, grids, teams, grid slots, team slots, recurring task progress, recurring task customizations, and profile/progression state. Character, weapon, summon, and recurring task registries are preserved.
					</p>
				</div>

				<div class="alert alert-error items-start text-sm">
					<p>
						This does not create a backup. Export a full database backup first if you may need to recover current copy-state data.
					</p>
				</div>

				<label class="form-control">
					<span class="label pb-1 text-sm font-semibold">Confirmation phrase</span>
					<span class="mb-2 text-xs text-base-content/60">
						Type <strong class="font-mono text-base-content">{CLEAR_COPY_STATE_CONFIRMATION}</strong> to enable this action.
					</span>
					<input
						type="text"
						class="input input-bordered min-h-11 font-mono text-sm"
						placeholder={CLEAR_COPY_STATE_CONFIRMATION}
						bind:value={resetConfirmationText}
						disabled={resetting || seeding}
					/>
				</label>

				<label class="flex min-h-11 items-start gap-3 rounded-md border border-error/20 bg-error/5 p-3 text-sm">
					<input
						type="checkbox"
						class="checkbox checkbox-error mt-0.5"
						bind:checked={resetAccepted}
						disabled={resetting || seeding}
					/>
					<span class="text-error-content font-medium">
						I understand this clears account copy-state data and resets profile/progression flags without deleting canonical registry rows.
					</span>
				</label>

				<button type="button" class="btn btn-error min-h-11 w-full" on:click={() => runResetAction('clear')} disabled={!canResetCopyState}>
					{#if resetting}
						<span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
						Updating account...
					{:else}
						Clear Copy-State Data
					{/if}
				</button>
			</div>
		</div>

		<div class="card border border-primary/30 bg-base-100 shadow-sm">
			<div class="card-body gap-4 p-5">
				<div>
					<h2 class="card-title text-lg text-primary">Seed Wind Omega Test Grid</h2>
					<p class="mt-1 text-sm leading-relaxed text-base-content/70">
						First clears account copy-state data, then creates the deterministic Wind Omega fixture for simulator testing: Yamato setup, Yurius, Narmaya (Grand), Seofon, Estarriola, Katzelia, Opus 250, Joyeuse, Seven-Star Sword, and Tiamat Omega 250.
					</p>
				</div>

				<div class="alert alert-info items-start text-sm">
					<p>
						This fixture is for local testing and tactical-engine QA. It intentionally overwrites current copy-state data before inserting the dummy grid and team.
					</p>
				</div>

				<label class="form-control">
					<span class="label pb-1 text-sm font-semibold">Confirmation phrase</span>
					<span class="mb-2 text-xs text-base-content/60">
						Type <strong class="font-mono text-base-content">{SEED_DUMMY_DATA_CONFIRMATION}</strong> to enable this action.
					</span>
					<input
						type="text"
						class="input input-bordered min-h-11 font-mono text-sm"
						placeholder={SEED_DUMMY_DATA_CONFIRMATION}
						bind:value={seedConfirmationText}
						disabled={resetting || seeding}
					/>
				</label>

				<label class="flex min-h-11 items-start gap-3 rounded-md border border-primary/20 bg-primary/5 p-3 text-sm">
					<input
						type="checkbox"
						class="checkbox checkbox-primary mt-0.5"
						bind:checked={seedAccepted}
						disabled={resetting || seeding}
					/>
					<span class="font-medium">
						I understand this replaces current account copy-state data with deterministic dummy simulator data.
					</span>
				</label>

				<button type="button" class="btn btn-primary min-h-11 w-full" on:click={() => runResetAction('seed')} disabled={!canSeedDummyData}>
					{#if seeding}
						<span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
						Updating account...
					{:else}
						Seed Dummy Test Data
					{/if}
				</button>
			</div>
		</div>
	</section>
	<section class="mt-12 flex justify-center border-t border-base-200 pt-8 pb-4">
		<a href="/setup" class="link link-hover text-xs text-base-content/50 flex items-center gap-1">
			Looking to reset or initialize your account? <span class="text-base-content/70">→ Account setup utilities</span>
		</a>
	</section>
</div>
