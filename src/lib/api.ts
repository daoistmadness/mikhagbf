export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
	const response = await fetch(url, options);

	if (!response.ok) {
		let errorMessage = `HTTP Error ${response.status}: ${response.statusText}`;
		try {
			const data = await response.json() as { error?: unknown };
			if (typeof data.error === 'string') {
				errorMessage = data.error;
			}
		} catch (e) {
			// Response was not JSON, fallback to standard error message
		}
		console.error('apiFetch error:', errorMessage);
		throw new Error(errorMessage);
	}

	// Read as text first to handle empty responses (like 204 No Content)
	const text = await response.text();
	if (!text) {
		return {} as T;
	}

	return JSON.parse(text) as T;
}
