import { describe, expect, test } from 'bun:test';
import {
	buildExportPayloadFreshnessSignature,
	buildPromptSignature
} from '../src/lib/export-prompt-signature';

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
});
