import { expect, test, describe } from 'bun:test';

const BASE_URL = process.env.BASE_URL;
const describeLiveApi = BASE_URL ? describe : describe.skip;

describeLiveApi('Roster export scopes', () => {
  test('full export still works', async () => {
    const res = await fetch(`${BASE_URL}/api/export/roster`);
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.meta.export_type).toBe('full');
  });

  test('full export exposes derived contract fields and omits placeholder buckets', async () => {
    const res = await fetch(`${BASE_URL}/api/export/roster`);
    expect(res.status).toBe(200);
    const body = await res.json() as any;

    expect(body.summary.payload_stats.estimated_json_bytes).toBeGreaterThan(0);

    expect(typeof body.recurring_tasks.summary.daily_completed).toBe('number');
    expect(typeof body.recurring_tasks.summary.weekly_completed).toBe('number');
    expect(typeof body.recurring_tasks.summary.monthly_completed).toBe('number');

    expect(Array.isArray(body.readiness_summary.ai_export_checks)).toBe(true);
    expect(body.readiness_summary.ai_export_checks.length).toBeGreaterThan(0);
    for (const check of body.readiness_summary.ai_export_checks) {
      expect(typeof check.key).toBe('string');
      expect(typeof check.label).toBe('string');
      expect(typeof check.ready).toBe('boolean');
      expect(typeof check.fixHref).toBe('string');
    }

    expect(body.summary).not.toHaveProperty('grand_characters');
    expect(body.summary).not.toHaveProperty('eternals');
    expect(body.summary).not.toHaveProperty('evokers');
    expect(body.summary).not.toHaveProperty('providence_summons');
    expect(body.summary).not.toHaveProperty('revans_weapons');
  });

  test('full export omits detailed character wiki payloads by default', async () => {
    const res = await fetch(`${BASE_URL}/api/export/roster`);
    expect(res.status).toBe(200);
    const body = await res.json() as any;

    expect(body.characters.length).toBeGreaterThan(0);
    expect(body.characters[0]).not.toHaveProperty('wiki_details');
  });

  test('full export includes detailed character wiki payload key when requested', async () => {
    const res = await fetch(`${BASE_URL}/api/export/roster?include_character_details=true`);
    expect(res.status).toBe(200);
    const body = await res.json() as any;

    expect(body.characters.length).toBeGreaterThan(0);
    expect(body.characters[0]).toHaveProperty('wiki_details');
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
