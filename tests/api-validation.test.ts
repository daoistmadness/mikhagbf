import { expect, test, describe } from 'bun:test';

const BASE_URL = process.env.BASE_URL;
const describeLiveApi = BASE_URL ? describe : describe.skip;

describeLiveApi('API Validation', () => {
  describe('Characters', () => {
    test('POST /api/characters - missing name returns 400', async () => {
      const res = await fetch(`${BASE_URL}/api/characters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ element: 'Fire', version: 'Standard' }),
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('Validation failed');
    });

    test('PUT /api/characters - missing id returns 400', async () => {
      const res = await fetch(`${BASE_URL}/api/characters`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test' }),
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('Validation failed');
    });

    test('DELETE /api/characters - invalid id type returns 400', async () => {
      const res = await fetch(`${BASE_URL}/api/characters`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'not-a-number' }),
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('Validation failed');
    });
  });

  describe('Weapons', () => {
    test('POST /api/weapons - missing fields returns 400', async () => {
      const res = await fetch(`${BASE_URL}/api/weapons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'New Weapon' }),
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('Validation failed');
    });

    test('PUT /api/weapons - forbidden fields returns 400', async () => {
      const res = await fetch(`${BASE_URL}/api/weapons`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 1, stars: 4 }),
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toContain('updated via the copy management endpoint');
    });
  });

  describe('Summons', () => {
    test('POST /api/summons - missing fields returns 400', async () => {
      const res = await fetch(`${BASE_URL}/api/summons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'New Summon' }),
      });
      expect(res.status).toBe(400);
    });

    test('PUT /api/summons - forbidden fields returns 400', async () => {
      const res = await fetch(`${BASE_URL}/api/summons`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 1, notes: 'Some notes' }),
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toContain('managed via the copy endpoint');
    });
  });
});
