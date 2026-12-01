// Browser-only face recognition helpers (face-api, models from CDN).
type FaceApi = typeof import('@vladmandic/face-api');
let api: Promise<FaceApi> | null = null;
const MODELS = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model';

export function loadFace() {
  api ??= (async () => {
    const f = await import('@vladmandic/face-api');
    await (f.tf as unknown as { ready: () => Promise<void> }).ready();
    await Promise.all([
      f.nets.ssdMobilenetv1.loadFromUri(MODELS),
      f.nets.faceLandmark68Net.loadFromUri(MODELS),
      f.nets.faceRecognitionNet.loadFromUri(MODELS),
    ]);
    return f;
  })();
  api.catch(() => { api = null; });
  return api;
}

/** One face's 128-number descriptor, or null when no single clear face is visible. */
export async function describe(input: HTMLVideoElement | HTMLImageElement) {
  const f = await loadFace();
  const r = await f.detectSingleFace(input, new f.SsdMobilenetv1Options({ minConfidence: 0.6 })).withFaceLandmarks().withFaceDescriptor();
  return r ? Array.from(r.descriptor) : null;
}

export function bestMatch<T extends { face: number[] | null }>(desc: number[], people: T[], threshold = 0.5) {
  let best: { p: T; d: number } | null = null;
  for (const p of people) {
    if (!p.face) continue;
    let s = 0;
    for (let i = 0; i < 128; i++) s += (p.face[i] - desc[i]) ** 2;
    const d = Math.sqrt(s);
    if (!best || d < best.d) best = { p, d };
  }
  return best && best.d < threshold ? best : null;
}

// ---------- Fingerprint via the device's built-in sensor (WebAuthn) ----------
const b64u = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const rand = () => crypto.getRandomValues(new Uint8Array(32));

export async function fingerprintSupported() {
  return typeof window !== 'undefined' && !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false));
}

export async function enrollFingerprint(personRef: string, name: string) {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: rand(), rp: { name: 'School Attendance' },
      user: { id: new TextEncoder().encode(personRef.slice(0, 64)), name, displayName: name },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60_000, attestation: 'none',
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('Fingerprint enrollment cancelled');
  return b64u(cred.rawId);
}

export async function scanFingerprint(credentialIds: string[]) {
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: rand(), userVerification: 'required', timeout: 60_000,
      allowCredentials: credentialIds.map(id => ({ type: 'public-key' as const, id: fromB64u(id), transports: ['internal' as const] })),
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('Scan cancelled');
  return b64u(cred.rawId);
}
