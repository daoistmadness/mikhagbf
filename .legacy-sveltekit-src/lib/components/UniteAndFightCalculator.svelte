<script lang="ts">
	import { calculateUnFRequirements, type UnFRequirementsOutput } from '$lib/gbf-event-calculator';

	let targetHonorM = $state(1000); // 1,000M = 1B
	let targetBoxes = $state(45);
	let preferredNmTier = $state<'NM90' | 'NM95' | 'NM150' | 'NM200'>('NM200');

	let reqs = $derived<UnFRequirementsOutput>(
		calculateUnFRequirements({
			targetHonor: targetHonorM * 1_000_000,
			targetBoxes,
			preferredNmTier
		})
	);

	function formatNumber(num: number): string {
		return num.toLocaleString();
	}
</script>

<div class="card bg-base-200 border border-base-300 p-6 space-y-6">
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-base-300 pb-4">
		<div>
			<h3 class="text-lg font-bold text-base-content flex items-center gap-2">
				<span>⚔️</span> Guild War (Unite & Fight) Calculator
			</h3>
			<p class="text-xs text-base-content/70">
				Calculate meat, token, and Nightmare fight requirements for your target honor and box goals.
			</p>
		</div>
		<div class="badge badge-secondary font-mono text-xs">
			Target: {(targetHonorM / 1000).toFixed(1)}B Honor / {targetBoxes} Boxes
		</div>
	</div>

	<div class="grid grid-cols-1 md:grid-cols-3 gap-6">
		<div>
			<label for="honorRange" class="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
				Individual Honor Goal: {formatNumber(targetHonorM)} Million ({(targetHonorM / 1000).toFixed(2)}B)
			</label>
			<input
				id="honorRange"
				type="range"
				min="90"
				max="3000"
				step="10"
				bind:value={targetHonorM}
				class="range range-primary range-sm"
			/>
			<div class="flex justify-between text-[10px] text-base-content/50 mt-1 font-mono">
				<span>90M (Tier 1)</span>
				<span>1B (Top 90k)</span>
				<span>2.5B+ (Endgame)</span>
			</div>
		</div>

		<div>
			<label for="boxRange" class="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
				Target Box Count: {targetBoxes} Boxes
			</label>
			<input
				id="boxRange"
				type="range"
				min="1"
				max="80"
				step="1"
				bind:value={targetBoxes}
				class="range range-secondary range-sm"
			/>
			<div class="flex justify-between text-[10px] text-base-content/50 mt-1 font-mono">
				<span>4-Box (Recruit)</span>
				<span>45-Box (FLB/ULB)</span>
				<span>80-Box (Reset)</span>
			</div>
		</div>

		<div>
			<label for="nmTierSelect" class="block text-xs font-semibold uppercase tracking-wider text-base-content/70 mb-2">
				Main Solo Nightmare Tier
			</label>
			<select id="nmTierSelect" bind:value={preferredNmTier} class="select select-bordered select-sm w-full text-xs">
				<option value="NM200">NM200 (13.4M Honor / 20 Meat)</option>
				<option value="NM150">NM150 (4.1M Honor / 20 Meat)</option>
				<option value="NM95">NM95 (910k Honor / 10 Meat)</option>
				<option value="NM90">NM90 (260k Honor / 5 Meat)</option>
			</select>
		</div>
	</div>

	<div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
		<div class="bg-base-100 p-4 rounded-xl border border-base-300 text-center">
			<div class="text-xs text-base-content/60 font-medium">Estimated Meat Req</div>
			<div class="text-xl font-bold font-mono text-warning mt-1">
				{formatNumber(reqs.estimatedMeatRequired)}
			</div>
			<div class="text-[10px] text-base-content/50 mt-0.5">EX+ hosts needed</div>
		</div>

		<div class="bg-base-100 p-4 rounded-xl border border-base-300 text-center">
			<div class="text-xs text-base-content/60 font-medium">Tokens for Boxes</div>
			<div class="text-xl font-bold font-mono text-primary mt-1">
				{formatNumber(reqs.totalTokensRequired)}
			</div>
			<div class="text-[10px] text-base-content/50 mt-0.5">Tokens required</div>
		</div>

		<div class="bg-base-100 p-4 rounded-xl border border-base-300 text-center">
			<div class="text-xs text-base-content/60 font-medium">{preferredNmTier} Fights</div>
			<div class="text-xl font-bold font-mono text-secondary mt-1">
				{formatNumber(reqs.totalNmFightsRequired)}
			</div>
			<div class="text-[10px] text-base-content/50 mt-0.5">Fights to target</div>
		</div>

		<div class="bg-base-100 p-4 rounded-xl border border-base-300 text-center">
			<div class="text-xs text-base-content/60 font-medium">Tokens Generated</div>
			<div class="text-xl font-bold font-mono text-success mt-1">
				{formatNumber(reqs.tokensFromMeat + reqs.tokensFromNm)}
			</div>
			<div class="text-[10px] text-base-content/50 mt-0.5">From Meat + NM</div>
		</div>
	</div>
</div>
