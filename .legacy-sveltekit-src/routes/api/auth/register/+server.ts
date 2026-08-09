import type { RequestHandler } from './$types';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import { registerUser, setPendingRegistrationCookie } from '$lib/server/auth';

export const POST: RequestHandler = async ({ request, cookies, platform }) => {
	const env = platform?.env;
	if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

	try {
		let preferredUserId: string | undefined;
		try {
			const body = (await request.json()) as { preferredUserId?: string };
			if (body && typeof body.preferredUserId === 'string') {
				preferredUserId = body.preferredUserId;
			}
		} catch {
			// Body is optional
		}

		const result = await registerUser(getDb(env), preferredUserId);
		setPendingRegistrationCookie(cookies, result.userId);
		return apiOk(
			{
				token: result.token,
				message: 'Save this token. It cannot be recovered.'
			},
			201
		);
	} catch (error) {
		console.error('Failed to register user', error);
		return apiError(500, 'INTERNAL_ERROR', 'Failed to create account.');
	}
};
