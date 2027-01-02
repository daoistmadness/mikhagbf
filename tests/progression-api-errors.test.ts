import { expect, test } from 'bun:test';
import { ProgressionServiceError, updateProgression } from '../app/lib/services/progression';
import { progressionErrorResponse } from '../app/lib/progression-error-response';
import { registerUser, type AppDb } from '../app/lib/auth';
import { createTestDb } from './helpers/test-db';

test('missing progression records retain a typed not-found error', async () => {
  const db = createTestDb();
  const { userId } = await registerUser(db as unknown as AppDb);

  await expect(updateProgression(db as unknown as AppDb, userId, 'proud-quests', 'not-present', { cleared: true }))
    .rejects.toBeInstanceOf(ProgressionServiceError);
});

test('progression errors preserve expected not-found feedback', async () => {
  const response = progressionErrorResponse(new ProgressionServiceError('Proud quest not found.'), 'Proud quest');
  expect(response.status).toBe(404);
  expect(await response.json()).toMatchObject({ code: 'NOT_FOUND', error: 'Proud quest not found.' });
});

test('unexpected progression failures return a generic response', async () => {
  const response = progressionErrorResponse(new Error('SQLITE_BUSY: private table details'), 'Proud quest');
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ code: 'INTERNAL_ERROR', error: 'Proud quest request failed.' });
});
