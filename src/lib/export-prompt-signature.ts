import type { PromptDetail, PromptIntent, PromptModel } from '$lib/prompt-builder';

export type ExportPromptSignatureInput = {
	exportParamSignature: string;
	exportPayloadFreshnessSignature: string;
	promptIntent: PromptIntent;
	promptModel: PromptModel;
	promptDetail: PromptDetail;
	promptQuestion: string;
};

export function buildExportPayloadFreshnessSignature(payload: Record<string, any> | null) {
	return String(payload?.meta?.generated_at ?? '');
}

export function buildPromptSignature(input: ExportPromptSignatureInput) {
	return JSON.stringify({
		exportParamSignature: input.exportParamSignature,
		exportPayloadFreshnessSignature: input.exportPayloadFreshnessSignature,
		promptIntent: input.promptIntent,
		promptModel: input.promptModel,
		promptDetail: input.promptDetail,
		promptQuestion: input.promptQuestion.trim()
	});
}
