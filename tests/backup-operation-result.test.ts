import { describe, expect, test } from 'bun:test';
import { readResponseError } from '../src/lib/backup-operation-result';

describe('readResponseError', () => {
	test('reads flat project API errors with codes', async () => {
		const response = new Response(JSON.stringify({ error: 'Type the confirmation phrase.', code: 'VALIDATION_ERROR' }), {
			status: 400,
			headers: { 'content-type': 'application/json' }
		});

		await expect(readResponseError(response)).resolves.toEqual({
			message: 'Type the confirmation phrase.',
			code: 'VALIDATION_ERROR'
		});
	});

	test('reads nested API errors with codes', async () => {
		const response = new Response(
			JSON.stringify({ error: { message: 'This backup belongs to a different account.', code: 'BACKUP_USER_MISMATCH' } }),
			{
				status: 403,
				headers: { 'content-type': 'application/json' }
			}
		);

		await expect(readResponseError(response)).resolves.toEqual({
			message: 'This backup belongs to a different account.',
			code: 'BACKUP_USER_MISMATCH'
		});
	});

	test('falls back to HTTP status for non-JSON responses', async () => {
		const response = new Response('not json', { status: 502 });

		await expect(readResponseError(response)).resolves.toEqual({
			message: 'The request failed with HTTP 502.'
		});
	});
});
