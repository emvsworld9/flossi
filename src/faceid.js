/* فتح فلوسي بـ Face ID / Touch ID.
   الفكرة: مفتاح الوصول بيفضل زي ما هو على الجهاز (localStorage) ومش بيتغير.
   اللي بنضيفه فوقه قفل محلي: أول ما التطبيق يفتح بيسأل بصمة/platform authenticator
   قبل ما يديك الشاشة. لو البصمة مااشتغلتش أو اتلغت، شاشة مفتاح الوصول زي الأول.

   ليه WebAuthn مش حاجة تانية: الويب على iOS ملهوش أي API للبصمة غير WebAuthn
   (LocalAuthentication مش متاح للصفحات)، وهو شغال جوه تطبيقات الشاشة الرئيسية
   على iOS من زمان. الـ RP ID هنا هو نفس الدومين اللي التطبيق شغال عليه،
   و emvsworld9.github.io نطاق صالح لأنه eTLD+1 (github.io نفسها على قائمة النطاقات العامة).

   اللي القفل ده بيعمله بالظبط: يمنع اللي ماسك الموبايل من إنه يفتح التطبيق
   من غير وش صاحبه. هو مش خزنة تشفير: السر الحقيقي (مفتاح الوصول) لسه على الجهاز،
   وكل اللي بيعمله الـ Face ID إنه يبوّب الوصول للتطبيق. */

const FACEID_STORAGE = 'floosi_faceid_v1';
const CHALLENGE_BYTES = 32;
const TIMEOUT_MS = 120000;

export function faceIdSupported() {
  return Boolean(
    typeof window !== 'undefined' &&
    window.PublicKeyCredential &&
    navigator.credentials &&
    typeof navigator.credentials.create === 'function' &&
    typeof navigator.credentials.get === 'function' &&
    window.crypto && window.crypto.subtle
  );
}

/* هل الجهاز فيه بصمة/وش متاح للصفحة دي؟ بنسأل المتصفح نفسه، مش بنخمّن من نوع الجهاز. */
export async function platformAuthenticatorAvailable() {
  if (!faceIdSupported()) return false;
  try {
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return false;
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function readFaceIdRecord() {
  try {
    const raw = localStorage.getItem(FACEID_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.credentialId !== 'string' || !parsed.credentialId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hasFaceId() {
  return Boolean(readFaceIdRecord());
}

export function forgetFaceId() {
  try { localStorage.removeItem(FACEID_STORAGE); } catch { /* مش مهم */ }
}

/* نفس دومين الصفحة. الـ RP ID لازم يساوي الدومين الفعلي أو أصل أعلى منه،
   والدومين الفعلي نفسه دايماً صالح. */
function relyingPartyId() {
  return location.hostname;
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function base64url(bytes) {
  let binary = '';
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64url(text) {
  const normalized = String(text || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/* تسجيل بصمة الجهاز: مرة واحدة، من لمسة زرار في الإعدادات (Safari بيطلب لمسة). */
export async function enrollFaceId() {
  if (!(await platformAuthenticatorAvailable())) {
    const error = new Error('unsupported');
    error.name = 'NotSupportedError';
    throw error;
  }
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(CHALLENGE_BYTES),
      rp: { id: relyingPartyId(), name: 'فلوسي' },
      user: { id: randomBytes(16), name: 'floosi', displayName: 'فلوسي' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'discouraged',
        requireResidentKey: false,
      },
      attestation: 'none',
      timeout: TIMEOUT_MS,
    },
  });
  if (!credential || !credential.rawId) {
    const error = new Error('cancelled');
    error.name = 'NotAllowedError';
    throw error;
  }
  const record = {
    v: 1,
    credentialId: base64url(new Uint8Array(credential.rawId)),
    rpId: relyingPartyId(),
    createdAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(FACEID_STORAGE, JSON.stringify(record));
  } catch {
    const error = new Error('storage');
    error.name = 'QuotaExceededError';
    throw error;
  }
  return record;
}

/* الرد لازم يكون من نفس المفتاح المسجل، ومن نفس الدومين، وفيه تحقق مستخدم (وش/بصمة/كود الجهاز). */
async function assertionLooksRight(record, assertion, challenge) {
  if (!assertion || !assertion.response) return false;
  const authData = new Uint8Array(assertion.response.authenticatorData || []);
  const clientDataJSON = new Uint8Array(assertion.response.clientDataJSON || []);
  if (authData.length < 37) return false;
  let clientData;
  try {
    clientData = JSON.parse(new TextDecoder().decode(clientDataJSON));
  } catch {
    return false;
  }
  if (clientData.type !== 'webauthn.get') return false;
  if (clientData.challenge !== base64url(challenge)) return false;
  if (clientData.origin !== location.origin) return false;
  const expectedRpId = record.rpId || relyingPartyId();
  const rpHash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(expectedRpId)));
  if (!sameBytes(rpHash, authData.subarray(0, 32))) return false;
  const flags = authData[32];
  const userPresent = (flags & 0x01) !== 0;
  const userVerified = (flags & 0x04) !== 0;
  return userPresent && userVerified;
}

/* طلب الفتح: بيرجّع { ok } أو { ok:false, reason } — مش بيرمي، عشان الشاشة تعرف تقول إيه. */
export async function unlockWithFaceId() {
  const record = readFaceIdRecord();
  if (!record) return { ok: false, reason: 'missing' };
  const challenge = randomBytes(CHALLENGE_BYTES);
  let assertion;
  try {
    assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: record.rpId || relyingPartyId(),
        allowCredentials: [{ type: 'public-key', id: fromBase64url(record.credentialId), transports: ['internal'] }],
        userVerification: 'required',
        timeout: TIMEOUT_MS,
      },
    });
  } catch (error) {
    return { ok: false, reason: String(error?.name || 'error') };
  }
  if (!assertion) return { ok: false, reason: 'cancelled' };
  const right = await assertionLooksRight(record, assertion, challenge);
  if (!right) return { ok: false, reason: 'mismatch' };
  return { ok: true };
}
