/*
 * The secret part of a feed address: the feed id, a dot, and the HMAC-SHA-256 of
 * 'myco-calendar-v1:' + feed id in hex, made with the project's signing key. A token that does not
 * verify yields null. The signing key is 64 lowercase hex characters, used as the 32 bytes they
 * spell; any other text is no key. A new key makes every link already given out invalid.
 * See docs/deployment.md, "Calendar sync".
 */

const encoder = new TextEncoder();
const keyPattern = /^[0-9a-f]{64}$/;
const tokenPattern = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([0-9a-f]{64})$/;

const bytesOf = (hex: string) => Uint8Array.from(hex.match(/../g)!, (byte) => Number.parseInt(byte, 16));

/** The project's signing key, or null when the secret is not 64 lowercase hex characters. */
export async function importCalendarSigningKey(secret: string | undefined): Promise<CryptoKey | null> {
  if (!secret || !keyPattern.test(secret)) return null;
  return crypto.subtle.importKey('raw', bytesOf(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function signingInput(id: string) {
  return encoder.encode('myco-calendar-v1:' + id);
}

export async function signCalendarToken(key: CryptoKey, id: string) {
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, signingInput(id)));
  const hex = Array.from(signature, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return id + '.' + hex;
}

export async function verifyCalendarToken(key: CryptoKey, token: string) {
  const match = tokenPattern.exec(token);
  if (!match) return null;
  const [, id, hex] = match;
  return (await crypto.subtle.verify('HMAC', key, bytesOf(hex), signingInput(id))) ? id : null;
}
