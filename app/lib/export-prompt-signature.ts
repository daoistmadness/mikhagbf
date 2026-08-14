import type { PromptDetail, PromptIntent, PromptModel, TargetContent } from './prompt-builder';

export type ExportPromptSignatureInput = {
	exportParamSignature: string;
	exportPayloadFreshnessSignature: string;
	promptIntent: PromptIntent;
	promptModel: PromptModel;
	promptDetail: PromptDetail;
	promptQuestion: string;
	targetContent?: TargetContent;
	customTargetContext?: string;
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
		promptQuestion: input.promptQuestion.trim(),
		targetContent: input.targetContent ?? 'general_farming',
		customTargetContext: input.customTargetContext?.trim() ?? ''
	});
}
