import { expect, test } from 'bun:test';
import { buildPublicExportUrl } from '../app/lib/services/public-export';

test('public export links use the configured origin when supplied', () => {
  expect(
    buildPublicExportUrl('https://preview.example.dev', 'abc123', 'https://roster.example.com'),
  ).toBe('https://roster.example.com/share/abc123');
});
