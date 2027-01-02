import { describe, expect, test } from 'bun:test';
import { parseCookies } from '../app/middleware/context';

describe('parseCookies', () => {
  test('ignores malformed cookie values and continues parsing valid siblings', () => {
    expect(() => parseCookies('auth_session=%')).not.toThrow();
    expect(parseCookies('auth_session=%')).not.toHaveProperty('auth_session');
    expect(parseCookies('auth_session=%; next=valid')).toEqual({ next: 'valid' });
  });
});
