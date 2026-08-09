export type OperationName = 'export' | 'restore' | 'clear' | 'seed';
export type ResultKind = 'info' | 'success' | 'error';

export interface OperationResult {
	operation: OperationName;
	kind: ResultKind;
	title: string;
	message: string;
	code?: string;
	details?: string[];
}

export type ResponseErrorDetails = {
	message: string;
	code?: string;
};

export async function readResponseError(response: Response): Promise<ResponseErrorDetails> {
	try {
		const payload = await response.json();

		if (payload && typeof payload === 'object') {
			if (
				'error' in payload &&
				payload.error &&
				typeof payload.error === 'object' &&
				'message' in payload.error &&
				typeof payload.error.message === 'string'
			) {
				return {
					message: payload.error.message,
					code:
						'code' in payload.error && typeof payload.error.code === 'string'
							? payload.error.code
							: undefined
				};
			}

			if ('error' in payload && typeof payload.error === 'string') {
				return {
					message: payload.error,
					code: 'code' in payload && typeof payload.code === 'string' ? payload.code : undefined
				};
			}
		}
	} catch {
		// Fall through to the HTTP status fallback.
	}

	return { message: `The request failed with HTTP ${response.status}.` };
}
