import { expect, test, describe } from 'bun:test';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';

describe('Grid Highlander Configuration API', () => {
  test('creates, fetches, updates, and deletes grid with Highlander configuration', async () => {
    // 1. Create a grid with Highlander enabled and a reason
    const createRes = await fetch(`${BASE_URL}/api/grids`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        element: 'Earth',
        name: 'Earth Highlander Test Grid',
        category: 'Test',
        highlanderEnabled: true,
        highlanderReason: '  Caim backline  ' // Needs trimming
      })
    });
    expect(createRes.status).toBe(200);
    const createBody = await createRes.json() as any;
    const gridId = createBody.data.id;
    expect(createBody.data.highlanderEnabled).toBe(true);
    expect(createBody.data.highlanderReason).toBe('Caim backline');

    // 2. Fetch the grid to verify details
    const getRes = await fetch(`${BASE_URL}/api/grids/Earth?grid_id=${gridId}`);
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json() as any;
    expect(getBody.data.grid.highlanderEnabled).toBe(true);
    expect(getBody.data.grid.highlanderReason).toBe('Caim backline');

    // 3. Update the grid to disable Highlander and trim empty reason to null
    const putRes = await fetch(`${BASE_URL}/api/grids/Earth`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: gridId,
        name: 'Earth Highlander Test Grid Updated',
        category: 'Test Updated',
        highlanderEnabled: false,
        highlanderReason: '   ' // Empty whitespace -> null
      })
    });
    expect(putRes.status).toBe(200);
    const putBody = await putRes.json() as any;
    expect(putBody.data.grid.highlanderEnabled).toBe(false);
    expect(putBody.data.grid.highlanderReason).toBeNull();

    // 4. Fetch to verify updated values
    const getRes2 = await fetch(`${BASE_URL}/api/grids/Earth?grid_id=${gridId}`);
    expect(getRes2.status).toBe(200);
    const getBody2 = await getRes2.json() as any;
    expect(getBody2.data.grid.highlanderEnabled).toBe(false);
    expect(getBody2.data.grid.highlanderReason).toBeNull();

    // 5. Verify grids list summary exposes the fields
    const listRes = await fetch(`${BASE_URL}/api/grids?element=Earth`);
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json() as any;
    const summary = listBody.data.find((g: any) => g.id === gridId);
    expect(summary).toBeDefined();
    expect(summary.highlanderEnabled).toBe(false);
    expect(summary.highlanderReason).toBeNull();

    // 6. Delete the test grid
    const delRes = await fetch(`${BASE_URL}/api/grids/Earth`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: gridId })
    });
    expect(delRes.status).toBe(200);
  });
});
