import { describe, expect, it, vi } from 'vitest';

const setDoc = vi.fn();
const getDoc = vi.fn();
vi.mock('firebase/firestore', () => ({ doc: (_db: unknown, c: string, id: string) => ({ c, id }), setDoc: (...a: unknown[]) => setDoc(...a), getDoc: (...a: unknown[]) => getDoc(...a) }));

import { createOnce, stableDocId } from './idempotentWrite';

describe('stableDocId', () => {
  it('is deterministic and rules-safe', () => {
    const a = stableDocId('c', 'uid1', ' जोहार ', 'नमस्ते');
    expect(a).toBe(stableDocId('c', 'uid1', 'जोहार', 'नमस्ते'));
    expect(a).toMatch(/^[a-zA-Z0-9_-]{1,128}$/);
  });
  it('differs by owner and content', () => {
    expect(stableDocId('c', 'u1', 'a', 'b')).not.toBe(stableDocId('c', 'u2', 'a', 'b'));
    expect(stableDocId('c', 'u1', 'a', 'b')).not.toBe(stableDocId('c', 'u1', 'a', 'c'));
  });
});

describe('createOnce', () => {
  it('creates on first call', async () => {
    setDoc.mockReset().mockResolvedValue(undefined);
    expect(await createOnce({} as never, 'contributions', 'x', { a: 1 })).toBe('created');
  });
  it('reports exists when a repeat is denied but the doc is there', async () => {
    setDoc.mockReset().mockRejectedValue({ code: 'permission-denied' });
    getDoc.mockReset().mockResolvedValue({ exists: () => true });
    expect(await createOnce({} as never, 'contributions', 'x', { a: 1 })).toBe('exists');
  });
  it('re-throws genuine denials and other errors', async () => {
    setDoc.mockReset().mockRejectedValue({ code: 'permission-denied' });
    getDoc.mockReset().mockResolvedValue({ exists: () => false });
    await expect(createOnce({} as never, 'c', 'x', {})).rejects.toMatchObject({ code: 'permission-denied' });
    setDoc.mockReset().mockRejectedValue({ code: 'unavailable' });
    await expect(createOnce({} as never, 'c', 'x', {})).rejects.toMatchObject({ code: 'unavailable' });
  });
});
