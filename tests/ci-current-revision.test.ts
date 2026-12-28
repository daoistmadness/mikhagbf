import { describe, expect, it } from 'bun:test';
import { assertCurrentMainHead, assertCurrentPullRequestHead } from '../scripts/assert-ci-current';

const currentSha = 'a'.repeat(40);
const oldSha = 'b'.repeat(40);

describe('CI deployment freshness guards', () => {
  it('accepts the current open PR head', () => {
    expect(() =>
      assertCurrentPullRequestHead(currentSha, { state: 'open', head: { sha: currentSha } }),
    ).not.toThrow();
  });

  it('rejects a closed or superseded PR before preview mutation', () => {
    expect(() =>
      assertCurrentPullRequestHead(currentSha, { state: 'closed', head: { sha: currentSha } }),
    ).toThrow('no longer open');
    expect(() =>
      assertCurrentPullRequestHead(currentSha, { state: 'open', head: { sha: oldSha } }),
    ).toThrow('superseded');
  });

  it('rejects a production revision that is no longer main', () => {
    expect(() => assertCurrentMainHead(currentSha, { sha: currentSha })).not.toThrow();
    expect(() => assertCurrentMainHead(currentSha, { sha: oldSha })).toThrow('superseded');
  });

  it('fails closed when GitHub returns malformed state', () => {
    expect(() => assertCurrentPullRequestHead(currentSha, { state: 'open', head: {} })).toThrow(
      'invalid pull request',
    );
    expect(() => assertCurrentMainHead(currentSha, {})).toThrow('invalid main commit');
  });
});
