import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const faceid = readFileSync(new URL('../src/faceid.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('the lock screen ships with the page, in the same voice as the key gate', () => {
  assert.equal(html.includes('id="faceLock"'), true);
  assert.equal(html.includes('id="faceLockBtn"'), true);
  assert.equal(html.includes('id="faceLockStatus"'), true);
  assert.equal(html.includes('id="faceLockTitle"'), true);
  assert.match(html, /<h1 id="faceLockTitle">افتح بـ Face ID<\/h1>/);
  assert.match(html, /id="faceLockBtn"[^>]*>افتح بـ Face ID</, 'the primary action says what it does');
  assert.equal(html.includes('id="faceLockKeyBtn"'), true, 'the key stays reachable from the lock');
  assert.match(html, /class="key-gate-wordmark"><strong>فلوسي<\/strong>/, 'it carries the app identity');
  assert.match(css, /\.face-lock \{ position: fixed; inset: 0; z-index: 132/, 'the lock covers the app, above the key gate');
  assert.match(css, /\.face-lock\[hidden\] \{ display: none; \}/);
});

test('Face ID is a lock on top of the stored key, never a replacement for it', () => {
  assert.equal(faceid.includes('floosi_access_key_v1'), false, 'the biometric module never touches the key');
  assert.equal(faceid.includes('ACCESS_KEY_STORAGE'), false);
  assert.match(app, /const ACCESS_KEY_STORAGE = 'floosi_access_key_v1'/, 'the key still lives where it did');
  assert.match(faceid, /const FACEID_STORAGE = 'floosi_faceid_v1'/, 'the credential id is all that is stored');
  assert.equal(/privateKey|password|pin/i.test(faceid), false, 'no secret is kept next to the credential');
});

test('the relying party is the page\'s own domain, which is what makes it work on github.io', () => {
  assert.match(faceid, /function relyingPartyId\(\) \{\n  return location\.hostname;/, 'the RP ID is the running hostname');
  assert.match(faceid, /rp: \{ id: relyingPartyId\(\), name: 'فلوسي' \}/);
  assert.match(faceid, /rpId: record\.rpId \|\| relyingPartyId\(\)/, 'the unlock asks for the same RP ID');
  assert.equal(/['"][a-z0-9.-]*github\.io['"]/.test(faceid), false, 'nothing is hard-coded to one host');
});

test('only the platform authenticator with user verification counts as Face ID', () => {
  assert.match(faceid, /authenticatorAttachment: 'platform'/);
  assert.match(faceid, /userVerification: 'required'/);
  assert.match(faceid, /residentKey: 'discouraged'/, 'a device-bound lock does not need a discoverable credential');
  assert.match(faceid, /isUserVerifyingPlatformAuthenticatorAvailable/, 'support is asked of the browser, not guessed from the device');
  assert.match(faceid, /allowCredentials: \[\{ type: 'public-key', id: fromBase64url\(record\.credentialId\), transports: \['internal'\] \}\]/, 'only this device\'s credential can answer');
});

test('an answer that did not come from this device is not accepted', () => {
  assert.match(faceid, /clientData\.type !== 'webauthn\.get'/, 'it must be an authentication, not a registration');
  assert.match(faceid, /clientData\.challenge !== base64url\(challenge\)/, 'the challenge is echoed back');
  assert.match(faceid, /clientData\.origin !== location\.origin/, 'the origin is checked');
  assert.match(faceid, /crypto\.subtle\.digest\('SHA-256', new TextEncoder\(\)\.encode\(expectedRpId\)\)/, 'and so is the RP ID hash');
  assert.match(faceid, /const userVerified = \(flags & 0x04\) !== 0/, 'user verification is required in the flags too');
  assert.match(faceid, /return userPresent && userVerified;/);
});

test('a device with Face ID opens on the lock, and the key screen is still the way back in', () => {
  assert.match(app, /const faceLock = needsFaceLock \? waitForFaceId\(\) : null;/, 'the lock is opened before the app is built');
  assert.match(app, /if \(faceLock\) \{\n    const opened = await faceLock;\n    if \(!opened\) return;\n  \}/, 'and nothing syncs until it is answered');
  assert.match(app, /if \(!hasAccessKey\(\)\) \{\n    void refreshFaceIdSupport\(\);\n    openKeyGate\(\);\n    return;\n  \}/, 'a device with no key still gets the key screen first');
  assert.match(app, /faceLockKeyBtn\.addEventListener\('click', \(\) => \{\n    settleFaceLock\(false\);\n    openKeyGate\(/, 'the fallback opens the key gate');
  assert.match(app, /if \(result\.reason === 'missing'\) \{\n      settleFaceLock\(false\);\n      openKeyGate\(/, 'a credential that no longer exists falls back instead of locking him out');
  assert.match(app, /const result = await unlockWithFaceId\(\);/, 'the lock asks the biometric module');
});

test('settings offers Face ID, and says the truth when the browser cannot do it', () => {
  assert.equal(html.includes('id="faceIdCard"'), true);
  assert.equal(html.includes('id="faceIdToggleBtn"'), true);
  assert.equal(html.includes('id="faceIdBtnLabel"'), true);
  assert.equal(html.includes('id="faceIdStatus"'), true);
  assert.match(app, /faceIdToggleBtn\.addEventListener\('click', \(\) => \{ void toggleFaceId\(\); \}\)/);
  assert.match(app, /await enrollFaceId\(\);/, 'enrolling happens from a tap, which is what Safari needs');
  assert.match(app, /forgetFaceId\(\);/, 'and it can be turned off again');
  assert.match(app, /if \(faceIdSupport === false\) \{\n    status\.textContent = 'المتصفح ده مابيدعمش الفتح بالبصمة/, 'an unsupported browser is told plainly');
  assert.match(app, /if \(!hasAccessKey\(\)\) \{\n    openKeyGate\('اكتب مفتاح الوصول الأول/, 'Face ID is never offered without a key behind it');
});

test('the whole lock screen is the trigger, not only the button', () => {
  assert.equal(html.includes('id="faceLockHint"'), true, 'the screen says that a tap anywhere starts it');
  assert.match(html, /id="faceLockBtn"[^>]*aria-describedby="faceLockHint"/, 'the button points at that line');
  assert.match(css, /\.face-lock-hint \{/, 'the line has its own quiet style');
  assert.match(app, /lock\.addEventListener\('click', event => \{/, 'a tap anywhere on the lock is wired');
  assert.match(app, /if \(target && target\.closest\('#faceLockBtn, #faceLockKeyBtn'\)\) return;/, 'the two buttons keep their own handlers, so one tap is one attempt');
  assert.match(app, /startFaceIdFromTap\(\);\n  \}\);/, 'and any other tap starts Face ID straight away');
});

test('the unlock is as fast as the phone allows', () => {
  assert.match(app, /lock\.addEventListener\('pointerdown', event => \{/, 'the request starts when the finger lands, not when it lifts');
  assert.match(app, /if \(typeof window\.PointerEvent === 'function'\)/, 'the click path stays for keyboards and old browsers');
  assert.match(app, /if \(faceLockPending\) return false;/, 'one tap is one attempt, even though it fires two events');
  assert.match(app, /function refusedWithoutAsking\(reason, startedAt\) \{/, 'a request the browser refused before opening anything is not his failed try');
  assert.match(app, /const needsFaceLock = hasAccessKey\(\) && hasFaceId\(\);\n  initFaceLock\(\);\n  const faceLock = needsFaceLock \? waitForFaceId\(\) : null;/, 'the lock opens first, before the app is built');
  const initBody = app.slice(app.indexOf('async function init()'));
  assert.equal(initBody.indexOf('const faceLock = needsFaceLock') < initBody.indexOf('renderAll();'), true, 'the lock is up before the first render');
  assert.match(app, /\/\/ حالة البصمة في الإعدادات بعد القفل، عشان سؤال المتصفح عن البصمة مايزاحمش طلب الفتح نفسه\./, 'the availability question waits until the unlock is done');
  assert.match(app, /perfMark\('flossi-lock-shown'\)/, 'the moment the lock is on screen is recorded');
  assert.match(app, /perfMark\('flossi-app-rendered'\)/, 'and so is the moment the app is ready behind it');
});

test('nothing flashes before the lock, and the app code is fetched in parallel', () => {
  assert.match(html, /localStorage\.getItem\('floosi_faceid_v1'\) && localStorage\.getItem\('floosi_access_key_v1'\)/, 'the page decides before the first paint');
  assert.match(html, /var root = document\.documentElement;\n        root\.classList\.add\('is-face-locked'\)/, 'and covers the app at once');
  assert.match(html, /__flossiUncover = setTimeout/, 'with a safety net if the app script never runs');
  assert.match(css, /html\.is-face-locked \.app-shell,\nhtml\.is-face-locked \.mobile-quick-fab,\nhtml\.is-face-locked \.pull-refresh \{ visibility: hidden; \}/, 'the content keeps its place but is not seen');
  assert.match(app, /function releaseFaceLockCover\(\) \{/, 'the cover is lifted when the lock is up');
  assert.match(html, /<link rel="modulepreload" href="src\/app\.js\?v=/, 'the app module is fetched as the page parses');
  assert.match(html, /<link rel="modulepreload" href="src\/faceid\.js\?v=/, 'and so are its modules');
});

test('the first attempt is made on open, quietly, and never counts against him', () => {
  assert.match(app, /openFaceLock\(\);\n    void attemptFaceId\(\{ auto: true \}\);/, 'the lock tries once as soon as it appears');
  assert.match(app, /function failFaceLock\(\{ auto \}\) \{\n  if \(auto\) return false;/, 'a silent attempt that the browser refuses is not a failed try');
  assert.match(app, /if \(!auto\) setFaceLockStatus\('بنسأل Face ID…', 'checking'\);/, 'the quiet attempt does not leave a stuck "asking" line on screen');
});

test('two failed tries bring the key field up by itself, with the reason on screen', () => {
  assert.match(app, /const FACE_LOCK_TRIES = 2;/, 'two tries, as he asked');
  assert.match(app, /faceLockFailures \+= 1;/, 'his own attempts are counted');
  assert.match(app, /if \(faceLockFailures >= FACE_LOCK_TRIES\) \{\n    settleFaceLock\(false\);\n    openKeyGate\('Face ID مافتحش مرتين ورا بعض\. اكتب مفتاح الوصول عشان تدخل\.', \{ mode: 'fallback' \}\);/, 'the second failure opens the key gate and says why');
  assert.match(app, /setFaceLockHint\(`فاضل \$\{FACE_LOCK_TRIES - faceLockFailures\} محاولة/, 'after the first failure the screen says what comes next');
  assert.match(app, /faceLockFailures = 0;/, 'the count starts clean every time the lock opens');
});

test('the Face ID fallback speaks as a fallback, not as a rejected key', () => {
  assert.match(app, /fallback: \{\n    eyebrow: 'مفتاح الوصول',\n    title: 'اكتب مفتاح الوصول',/, 'its own heading');
  assert.match(app, /lead: 'البصمة مامشيتش، والمفتاح هو اللي بيفتح التطبيق\.'/, 'and it explains why the key screen appeared');
  assert.equal(/fallback: \{[^}]*الجديد/.test(app), false, 'nothing tells him to type a new key when the old one still works');
  assert.match(app, /refused: kind === 'refused', mode: kind/, 'only a key the script refused wears the refused look');
});
