const enc = new TextEncoder();
const dec = new TextDecoder();

export function base64UrlEncode(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < arr.length; i += 1) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecode(str) {
  if (typeof str !== 'string' || !str.trim()) throw new Error('Invalid base64url input.');
  const clean = str.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const padLen = (4 - (clean.length % 4)) % 4;
  const binary = atob(clean + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function concatBytes(...parts) {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hmacSha256(keyBytes, dataBytes) {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, dataBytes);
  return new Uint8Array(sig);
}

export async function generateVapidKeys() {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const jwkPriv = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return {
    publicKey: base64UrlEncode(rawPub),
    privateKey: jwkPriv.d,
  };
}

export async function buildVapidAuthHeader({
  endpoint,
  publicKey,
  privateKey,
  subject = 'https://velodesk-bot.velodesk-sora.workers.dev',
  nowSec = Math.floor(Date.now() / 1000),
}) {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:') throw new Error('Push endpoint must use HTTPS.');
  const pubBytes = base64UrlDecode(publicKey);
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('Invalid VAPID public key.');
  }
  const privBytes = base64UrlDecode(privateKey);
  if (privBytes.length !== 32) {
    throw new Error('Invalid VAPID private key.');
  }

  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: base64UrlEncode(pubBytes.subarray(1, 33)),
    y: base64UrlEncode(pubBytes.subarray(33, 65)),
    d: base64UrlEncode(privBytes),
  };
  const signingKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const headerPart = base64UrlEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claimsPart = base64UrlEncode(enc.encode(JSON.stringify({
    aud: url.origin,
    exp: nowSec + 12 * 3600,
    sub: subject || 'https://velodesk-bot.velodesk-sora.workers.dev',
  })));
  const signingInput = `${headerPart}.${claimsPart}`;
  const signature = new Uint8Array(await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    enc.encode(signingInput)
  ));
  const jwt = `${signingInput}.${base64UrlEncode(signature)}`;
  return `vapid t=${jwt}, k=${base64UrlEncode(pubBytes)}`;
}

export async function encryptWebPushPayload(payload, subscription) {
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  const uaPublic = base64UrlDecode(p256dh);
  const authSecret = base64UrlDecode(auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error('Invalid subscription p256dh key.');
  }
  if (authSecret.length !== 16) {
    throw new Error('Invalid subscription auth secret.');
  }

  const ephemeral = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));
  const uaKey = await crypto.subtle.importKey(
    'raw',
    uaPublic,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: uaKey },
    ephemeral.privateKey,
    256
  ));

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prkKey = await hmacSha256(authSecret, ecdhSecret);
  const keyInfo = concatBytes(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1]));
  const ikm = await hmacSha256(prkKey, keyInfo);

  const prk = await hmacSha256(salt, ikm);
  const cek = (await hmacSha256(
    prk,
    concatBytes(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1]))
  )).subarray(0, 16);
  const nonce = (await hmacSha256(
    prk,
    concatBytes(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1]))
  )).subarray(0, 12);

  const plaintext = typeof payload === 'string'
    ? enc.encode(payload)
    : enc.encode(JSON.stringify(payload));
  const record = concatBytes(plaintext, new Uint8Array([2]));

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce },
    aesKey,
    record
  ));

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096, false);
  header[20] = asPublic.length;
  header.set(asPublic, 21);

  return concatBytes(header, ciphertext);
}

export async function decryptWebPushPayload(bodyBytes, subscriberPrivateKey, uaPublicBytes, authSecretBytes) {
  const buf = bodyBytes instanceof Uint8Array ? bodyBytes : new Uint8Array(bodyBytes);
  const salt = buf.subarray(0, 16);
  const idLen = buf[20];
  const asPublic = buf.subarray(21, 21 + idLen);
  const ciphertext = buf.subarray(21 + idLen);

  const asKey = await crypto.subtle.importKey(
    'raw',
    asPublic,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: asKey },
    subscriberPrivateKey,
    256
  ));

  const prkKey = await hmacSha256(authSecretBytes, ecdhSecret);
  const keyInfo = concatBytes(enc.encode('WebPush: info\0'), uaPublicBytes, asPublic, new Uint8Array([1]));
  const ikm = await hmacSha256(prkKey, keyInfo);
  const prk = await hmacSha256(salt, ikm);
  const cek = (await hmacSha256(
    prk,
    concatBytes(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1]))
  )).subarray(0, 16);
  const nonce = (await hmacSha256(
    prk,
    concatBytes(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1]))
  )).subarray(0, 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['decrypt']);
  const decrypted = new Uint8Array(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: nonce },
    aesKey,
    ciphertext
  ));
  let end = decrypted.length;
  while (end > 0 && decrypted[end - 1] === 0) end -= 1;
  if (end === 0 || decrypted[end - 1] !== 2) throw new Error('Invalid RFC 8188 record delimiter.');
  return dec.decode(decrypted.subarray(0, end - 1));
}

export function isValidPushSubscription(sub) {
  if (!sub || typeof sub !== 'object') return false;
  try {
    const url = new URL(String(sub.endpoint || ''));
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    const p256dh = base64UrlDecode(String(sub.keys?.p256dh || ''));
    const auth = base64UrlDecode(String(sub.keys?.auth || ''));
    return p256dh.length === 65 && p256dh[0] === 0x04 && auth.length === 16;
  } catch {
    return false;
  }
}

export async function sendWebPushNotification(subscription, payload, vapidConfig, fetchImpl = fetch) {
  if (!isValidPushSubscription(subscription)) {
    return { ok: false, expired: true, status: 400 };
  }
  const authorization = await buildVapidAuthHeader({
    endpoint: subscription.endpoint,
    publicKey: vapidConfig.publicKey,
    privateKey: vapidConfig.privateKey,
    subject: vapidConfig.subject,
  });
  const body = await encryptWebPushPayload(payload, subscription);
  const response = await fetchImpl(subscription.endpoint, {
    method: 'POST',
    headers: {
      authorization,
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: String(vapidConfig.ttl || 3600),
      urgency: vapidConfig.urgency || 'high',
    },
    body,
  });
  if (response.ok) return { ok: true, expired: false, status: response.status };
  const expired = response.status === 404 || response.status === 410;
  const detail = (await response.text().catch(() => '')).trim().slice(0, 200);
  return { ok: false, expired, status: response.status, detail };
}
