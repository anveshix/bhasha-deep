/**
 * Idempotent Firestore creates.
 *
 * `addDoc` mints a random id on every call, so a double-click, a re-run of a handler or an
 * "offline retry" writes the same record twice. Here the document id is derived from the record's
 * identity (owner + content), so running the same save again targets the same document.
 *
 * The security rules allow `create` for signed-in users but `update` only for admins. A repeat save
 * therefore comes back `permission-denied`; we then confirm the document really exists and report
 * `exists` instead of an error. Any other failure (network, validation) is re-thrown untouched.
 */
import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';

/** Deterministic, rules-safe id (`[a-zA-Z0-9_-]`, <= 128 chars) from the given identity parts. */
export function stableDocId(prefix: string, ...parts: Array<string | number>): string {
  const input = parts.map(p => String(p).trim().toLowerCase()).join('\u241f');
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0;
    h2 ^= h2 >>> 13;
  }
  return `${prefix}_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export type CreateOnceResult = 'created' | 'exists';

export async function createOnce(
  db: Firestore,
  collectionName: string,
  id: string,
  data: object
): Promise<CreateOnceResult> {
  const ref = doc(db, collectionName, id);
  try {
    await setDoc(ref, data as Record<string, unknown>);
    return 'created';
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') {
      try {
        if ((await getDoc(ref)).exists()) return 'exists';
      } catch {
        /* unreadable: fall through and report the original error */
      }
    }
    throw err;
  }
}
