import { describe, expect, test } from 'bun:test';
import { isValidRegistryImportBearer } from '../app/lib/registry-import-auth';

const token = 'A'.repeat(43);

describe('registry import bearer authentication', () => {
  test('accepts the configured token only on secure or loopback requests', async () => {
    const secure = new Request('https://app.example/api/sync/import/weapons', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    const local = new Request('http://localhost:3000/api/sync/import/weapons', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    const ipv6Loopback = new Request('http://[::1]:3000/api/sync/import/weapons', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    expect(await isValidRegistryImportBearer(secure, token)).toBe(true);
    expect(await isValidRegistryImportBearer(local, token)).toBe(true);
    expect(await isValidRegistryImportBearer(ipv6Loopback, token)).toBe(true);
  });

  test('rejects missing, malformed, mismatched, and foreign-origin credentials', async () => {
    const missing = new Request('https://app.example/api/sync/import/weapons', { method: 'POST' });
    const malformed = new Request('https://app.example/api/sync/import/weapons', { method: 'POST', headers: { Authorization: 'Bearer short' } });
    const mismatch = new Request('https://app.example/api/sync/import/weapons', { method: 'POST', headers: { Authorization: `Bearer ${'B'.repeat(43)}` } });
    const foreignOrigin = new Request('https://app.example/api/sync/import/weapons', { method: 'POST', headers: { Authorization: `Bearer ${token}`, Origin: 'https://evil.example' } });
    const insecureRemote = new Request('http://app.example/api/sync/import/weapons', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    expect(await isValidRegistryImportBearer(missing, token)).toBe(false);
    expect(await isValidRegistryImportBearer(malformed, token)).toBe(false);
    expect(await isValidRegistryImportBearer(mismatch, token)).toBe(false);
    expect(await isValidRegistryImportBearer(foreignOrigin, token)).toBe(false);
    expect(await isValidRegistryImportBearer(insecureRemote, token)).toBe(false);
    expect(await isValidRegistryImportBearer(mismatch, undefined)).toBe(false);
  });
});
