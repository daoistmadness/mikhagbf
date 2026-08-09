import { expect, type APIRequestContext, type BrowserContext } from '@playwright/test';

export const E2E_PIN = '2468';

export function cookiePair(response: { headers(): Record<string, string>; headersArray?: () => { name: string; value: string }[] }, name: string) {
	const setCookies = response.headersArray
		? response.headersArray().filter((header) => header.name.toLowerCase() === 'set-cookie').map((header) => header.value)
		: [response.headers()['set-cookie'] ?? ''];
	const cookie = setCookies
		.flatMap((setCookie) => setCookie.split(/,(?=\s*[^;,]+=)/))
		.map((part) => part.trim().split(';')[0])
		.find((part) => part.startsWith(`${name}=`));
	if (!cookie) throw new Error(`Missing ${name} cookie in response.`);
	return cookie;
}

export async function createE2EAccount(request: APIRequestContext, options?: { asAdmin?: boolean }) {
	const adminId = options?.asAdmin === true ? '007ea3ba-80a5-43ca-b848-ceedf1a80233' : undefined;
	const registerResponse = await request.post('/api/auth/register', {
		data: adminId ? { preferredUserId: adminId } : undefined
	});
	expect(registerResponse.ok()).toBeTruthy();
	const registered = (await registerResponse.json()) as { token: string };
	const token = registered.token;
	const pendingCookie = cookiePair(registerResponse, 'pending_auth_user');

	const pinResponse = await request.post('/api/auth/set-pin', {
		headers: { cookie: pendingCookie },
		data: { pin: E2E_PIN }
	});
	expect(pinResponse.ok()).toBeTruthy();
	const authCookie = cookiePair(pinResponse, 'auth_session');

	return { token, authCookie };
}

export async function authenticateContext(context: BrowserContext, authCookie: string) {
	const [, value] = authCookie.split('=');
	await context.addCookies([
		{
			name: 'auth_session',
			value,
			domain: '127.0.0.1',
			path: '/',
			httpOnly: true,
			sameSite: 'Strict'
		}
	]);
}

export async function createAndAuthenticateAccount(request: APIRequestContext, context: BrowserContext, options?: { asAdmin?: boolean }) {
	const { token, authCookie } = await createE2EAccount(request, options);
	await authenticateContext(context, authCookie);
	return { token, authCookie };
}
