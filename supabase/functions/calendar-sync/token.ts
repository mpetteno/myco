const encoder = new TextEncoder();
const tokenPattern = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([0-9a-f]{64})$/;

export function importCalendarSigningKey(secret: string) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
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
  const signature = Uint8Array.from(hex.match(/../g)!, (byte) => Number.parseInt(byte, 16));
  return (await crypto.subtle.verify('HMAC', key, signature, signingInput(id))) ? id : null;
}
