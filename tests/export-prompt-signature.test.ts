import { describe, expect, test } from 'bun:test';
import {
	buildExportPayloadFreshnessSignature,
	buildPromptSignature
} from '../app/lib/export-prompt-signature';

describe('export prompt signature', () => {
	test('changes when export payload freshness changes', () => {
		const base = {
			exportParamSignature: JSON.stringify({
				exportScope: 'team',
				exportElement: 'Fire',
				includeUnowned: false,
				includeCharacterDetails: false,
				promptOptimized: false,
				excludeUnownedCharacters: false
			}),
			promptIntent: 'analyze' as const,
			promptModel: 'openai' as const,
			promptDetail: 'full' as const,
			promptQuestion: 'Full account analysis'
		};

		const signatureA = buildPromptSignature({
			...base,
			exportPayloadFreshnessSignature: '123'
		});
		const signatureB = buildPromptSignature({
			...base,
			exportPayloadFreshnessSignature: '456'
		});

		expect(signatureA).not.toBe(signatureB);
		expect(buildExportPayloadFreshnessSignature({ meta: { generated_at: 456 } })).toBe('456');
	});

	test('changes when export options change even if freshness stays the same', () => {
		const common = {
			exportPayloadFreshnessSignature: '456',
			promptIntent: 'analyze' as const,
			promptModel: 'openai' as const,
			promptDetail: 'full' as const,
			promptQuestion: 'Full account analysis'
		};

		const teamSignature = buildPromptSignature({
			...common,
			exportParamSignature: JSON.stringify({ exportScope: 'team', exportElement: 'Fire' })
		});
		const fullSignature = buildPromptSignature({
			...common,
			exportParamSignature: JSON.stringify({ exportScope: 'full' })
		});

		expect(teamSignature).not.toBe(fullSignature);
	});

	test('changes when targetContent or customTargetContext changes', () => {
		const base = {
			exportParamSignature: JSON.stringify({ exportScope: 'full' }),
			exportPayloadFreshnessSignature: '456',
			promptIntent: 'analyze' as const,
			promptModel: 'universal' as const,
			promptDetail: 'full' as const,
			promptQuestion: 'Full account analysis',
			targetContent: 'general_farming' as const
		};

		const signatureFarm = buildPromptSignature(base);
		const signatureBurst = buildPromptSignature({
			...base,
			targetContent: 'burst' as const
		});
		const signatureCustom = buildPromptSignature({
			...base,
			customTargetContext: 'NM200 Water FA'
		});

		expect(signatureFarm).not.toBe(signatureBurst);
		expect(signatureFarm).not.toBe(signatureCustom);
	});
});
