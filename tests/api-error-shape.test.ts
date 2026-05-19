import { describe, expect, mock, test } from 'bun:test';

mock.module('$sveltejs/kit', () => ({
  json: mock((body: any, init?: ResponseInit) => {
    return new Response(JSON.stringify(body), {
      status: init?.status ?? 200,
      headers: { 'Content-Type': 'application/json' }
    });
  })
}));

const apiResponse = import('../src/lib/server/api-response');

describe('apiError helper', () => {
  test('returns correct shape for a known error code', async () => {
    const { apiError } = await apiResponse;

    const response = apiError(404, 'NOT_FOUND', 'Requested resource does not exist.');
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body).toEqual({
      error: 'Requested resource does not exist.',
      code: 'NOT_FOUND'
    });
  });

  test('does not include status in response body', async () => {
    const { apiError } = await apiResponse;

    const response = apiError(409, 'GRID_LINKED', 'Grid is linked to an active team.');
    const body = await response.json();

    expect(body).not.toHaveProperty('status');
    expect(body).toHaveProperty('error');
    expect(body).toHaveProperty('code');
  });
});
