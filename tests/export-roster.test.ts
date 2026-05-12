import { expect, test, describe } from 'bun:test';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';

describe('Roster export scopes', () => {
  test('full export still works', async () => {
    const res = await fetch(`${BASE_URL}/api/export/roster`);
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.meta.export_type).toBe('full');
  });

  test('owned-characters export returns grouped characters only', async () => {
    const res = await fetch(`${BASE_URL}/api/export/roster?scope=owned-characters`);
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.meta.export_type).toBe('owned_characters');
    expect(body.characters).toHaveProperty('Fire');
    expect(body.characters).not.toHaveProperty('weapons');
  });

  test('characters export requires element', async () => {
    const res = await fetch(`${BASE_URL}/api/export/roster?scope=characters`);
    expect(res.status).toBe(400);
  });

  test('characters export rejects invalid element', async () => {
    const res = await fetch(`${BASE_URL}/api/export/roster?scope=characters&element=Invalid`);
    expect(res.status).toBe(400);
  });

  test('team export for one element returns team shape', async () => {
    const res = await fetch(`${BASE_URL}/api/export/roster?scope=team&element=Fire`);
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.meta.export_type).toBe('element_team');
    expect(body.team.element).toBe('Fire');
    expect(body.team).toHaveProperty('linked_grid');
  });
});
