import { drawHand, fit } from './hand.js';
import { readLetter, square, describe, gap, mirror, NEAR } from './model.js';
import { LETTERS, NUMBERS, WORDS } from './signs.js';
import { load, save, download } from './store.js';
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const ctx = $('view').getContext('2d'), W = 960, H = 720, HOLD = 700, MAX = 60;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const DEFAULTS = { voice: '', rate: 1, pitch: 1, volume: 1, sure: 0.8, glove: true, face: false, body: false, sound: false, buzz: false, dark: false };
let prefs = { ...DEFAULTS, ...load('settings', {}) };
let hands, models, scores, text = '', demo = 0, target = '', mode = 'letters';
let files = null, tracker = null, stream = null, facing = 'user', loop = 0, held = { sign: '', since: 0, used: false };

const status = (t) => { if ($('status').textContent !== t) $('status').textContent = t; };
const how = (s) => LETTERS[s]?.[0] ?? NUMBERS[s] ?? 'your own sign';
const reveal = (id) => $(id).scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'center' });
function setText(t) { text = t.slice(0, MAX); $('text').textContent = text; for (const b of ['back', 'say', 'copy', 'clear', 'keep']) $(b).disabled = !text.trim(); $('space').disabled = !text || text.endsWith(' '); }
function label(sign, note) { $('letter').textContent = sign; $('letter').classList.toggle('long', sign.length > 2); $('how').textContent = note; }
const progress = (k) => { $('hold').style.transform = `scaleX(${k})`; };

/* The drawn hand */
const lerp = (a, b, t) => a.map((p, i) => p.map((v, j) => v + (b[i][j] - v) * t));
function paint(points) { ctx.fillStyle = '#0b2c75'; ctx.fillRect(0, 0, W, H); if (points) drawHand(ctx, points); }
const posed = (s) => fit(hands[s], W * .8, H).map((p) => [p[0] + W * .2, p[1], p[2]]);
let shown = null;
function pose(shape, ms, big = shape, note = how(shape)) {
  const from = shown, to = posed(shape), id = demo, t0 = performance.now();
  shown = to; label(big, note); $('view').setAttribute('aria-label', `A gloved hand signing ${big}`);
  if (!from || calm.matches || !ms) { paint(to); return; }
  (function step(now) { if (id !== demo) return; const t = Math.min(1, (now - t0) / ms), e = 1 - (1 - t) ** 3; paint(lerp(from, to, e)); if (t < 1) requestAnimationFrame(step); })(t0);
}
async function spell(word) {
  if (stream) stopCamera();
  const id = ++demo; target = ''; mark(); setText(''); status('');
  for (const c of word.toUpperCase()) {
    if (id !== demo) return;
    if (hands[c]) { pose(c, 260); setText(text + c); } else setText(text + ' ');
    await new Promise((r) => setTimeout(r, 850));
  }
}

/* Camera */
const CAMERA_ERRORS = { NotAllowedError: 'Camera access is blocked. Allow it in your browser’s site settings, then try again.', NotFoundError: 'No camera was found on this device. You can still type a word to see it signed.', NotReadableError: 'Another app is using the camera. Close it and try again.' };
async function openCamera() {
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
  $('video').srcObject = stream; await $('video').play();
  const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
  $('flip').hidden = all.filter((d) => d.kind === 'videoinput').length < 2;
}
async function make(kind, file, extra) {
  const vision = await import('./vendor/vision_bundle.mjs');
  files ||= await vision.FilesetResolver.forVisionTasks('vendor/wasm');
  const build = (delegate) => vision[kind].createFromOptions(files, { baseOptions: { modelAssetPath: `vendor/${file}.task`, delegate }, runningMode: 'VIDEO', ...extra });
  try { return await build('GPU'); } catch { return build('CPU'); }
}
async function startCamera() {
  const b = $('cam');
  if (stream) return stopCamera();
  if (!navigator.mediaDevices?.getUserMedia) return status('This browser cannot use a camera here. Open the page over https in a current browser.');
  b.disabled = true; demo++;
  try {
    status('Waiting for camera permission');
    await openCamera();
    if (!tracker) { status('Loading the hand tracker, about 22 MB the first time'); tracker = await make('HandLandmarker', 'hand_landmarker', { numHands: 1 }); }
    if (!stream) return;
    setText(''); label('', ''); b.textContent = 'Stop camera'; status('Show one hand to the camera');
    visit.from = performance.now(); fps = 0; loadExtras();
    if (innerWidth <= 860) reveal('stage');
    watch();
  } catch (e) {
    if (!CAMERA_ERRORS[e.name]) console.warn(e);
    const opened = !!stream; stopCamera(); status(CAMERA_ERRORS[e.name] || (opened ? 'The hand tracker did not load. Check your connection and try again.' : 'The camera could not be started. Check its permission and that nothing else is using it.'));
  } finally { b.disabled = false; }
}
function stopCamera() {
  cancelAnimationFrame(loop); stream?.getTracks().forEach((t) => t.stop()); stream = null; $('video').srcObject = null;
  if (visit.from) { visit.ms += performance.now() - visit.from; visit.from = 0; showVisit(); }
  if (take) endTake('The camera stopped, so nothing was saved.');
  $('cam').textContent = 'Start camera'; $('flip').hidden = $('track').hidden = true; progress(0); status(''); shown = null; pose(target && hands[target] ? target : 'V', 0);
}
$('flip').addEventListener('click', async () => {
  const before = facing; facing = facing === 'user' ? 'environment' : 'user';
  cancelAnimationFrame(loop); stream.getTracks().forEach((t) => t.stop()); $('flip').disabled = true; forget();
  try { await openCamera(); status(facing === 'user' ? 'Using the front camera' : 'Using the back camera'); watch(); }
  catch (e) { facing = before; stopCamera(); status(CAMERA_ERRORS[e.name] || 'That camera could not be started. Start the camera again to go back to the first one.'); }
  finally { $('flip').disabled = false; }
});

/* Face and body, only when asked for */
const extra = { face: null, body: null, busy: false }, BODY = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
async function loadExtras() {
  if (extra.busy || !stream) return;
  extra.busy = true;
  for (const [key, kind, file, options] of [['face', 'FaceLandmarker', 'face_landmarker', { numFaces: 1 }], ['body', 'PoseLandmarker', 'pose_landmarker_lite', { numPoses: 1 }]]) {
    if (!prefs[key] || extra[key]) continue;
    const name = key === 'face' ? 'Face' : 'Body';
    $('setStatus').textContent = `Loading ${key} tracking`;
    try { extra[key] = await make(kind, file, options); $('setStatus').textContent = `${name} tracking is on`; }
    catch (e) { console.warn(e); prefs[key] = false; writePrefs(); $('setStatus').textContent = `${name} tracking did not load. Check your connection and try again.`; }
  }
  extra.busy = false;
}
const seen = { face: null, body: null };
function trackExtras(v, now, place) {
  for (const key of ['face', 'body']) {
    if (!prefs[key] || !extra[key]) { seen[key] = null; continue; }
    const body = key === 'body';
    if (frame % 2 === (body ? 1 : 0)) { const r = extra[key].detectForVideo(v, now); seen[key] = (r.faceLandmarks || r.landmarks)[0] || null; }
    if (!seen[key]) continue;
    const P = seen[key].map(place), size = body ? 10 : 2.4;
    ctx.fillStyle = ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
    if (body) { ctx.beginPath(); for (const [a, b] of BODY) if (seen.body[a].visibility > .5 && seen.body[b].visibility > .5) { ctx.moveTo(P[a][0], P[a][1]); ctx.lineTo(P[b][0], P[b][1]); } ctx.stroke(); }
    for (const p of P) ctx.fillRect(p[0] - size / 2, p[1] - size / 2, size, size);
  }
}
let fps = 0, frame = 0, lastWrist = null, moving = 0, lastNote = 0;
function describeView(lm, now, dt) {
  fps = fps ? fps * .9 + 100 / dt : 1000 / dt;
  if (lm && lastWrist) moving = moving * .8 + .2 * Math.hypot(lm[0].x - lastWrist.x, lm[0].y - lastWrist.y) / (Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y) + .01) * 1000 / dt;
  lastWrist = lm ? lm[0] : null;
  if (now - lastNote < 500) return;
  lastNote = now; $('track').hidden = false;
  const parts = [lm ? (moving > 1 ? 'Hand moving' : 'Hand still') : 'No hand'];
  if (prefs.face && extra.face) parts.push(seen.face ? `face found, ${seen.face.length} points` : 'no face');
  if (prefs.body && extra.body) parts.push(seen.body ? `body found, ${seen.body.length} points` : 'no body');
  $('seen').textContent = `${parts.join(', ')}. ${Math.round(fps)} frames a second.`;
}
$('saySeen').addEventListener('click', () => speak($('seen').textContent));

/* Reading signs */
let recent = [], near = [], lastTime = -1, lastNow = 0;
function forget() { recent = []; near = []; held = { sign: '', since: 0, used: false }; progress(0); }
function watch() {
  loop = requestAnimationFrame(watch);
  const v = $('video');
  if (v.currentTime === lastTime || !v.videoWidth) return;
  lastTime = v.currentTime; frame++;
  const now = performance.now(), lm = tracker.detectForVideo(v, now).landmarks[0];
  const k = Math.max(W / v.videoWidth, H / v.videoHeight), dw = v.videoWidth * k, dh = v.videoHeight * k, ox = (W - dw) / 2, oy = (H - dh) / 2;
  const place = (p) => [ox + p.x * dw, oy + p.y * dh, p.z * dw];
  ctx.save(); if (facing === 'user') { ctx.translate(W, 0); ctx.scale(-1, 1); } ctx.drawImage(v, ox, oy, dw, dh);
  trackExtras(v, now, place);
  if (lm && prefs.glove) drawHand(ctx, lm.map(place), { alpha: .82 });
  ctx.restore();
  describeView(lm, now, Math.max(1, now - lastNow)); lastNow = now;
  const points = lm && square(lm, v.videoWidth, v.videoHeight);
  if (take) return record(points, now);
  if (!lm) { forget(); label('', target ? `Try ${target}: ${how(target)}` : ''); status('Show one hand to the camera'); return; }
  // Smooth over the last 0.4 seconds, not a number of frames, so slow devices do not mix two signs
  const fresh = (x) => now - x.at < 400, mine = ownSign(points);
  near = [...near.filter(fresh), { at: now, name: mine }];
  if (mine && near.filter((n) => n.name === mine).length * 2 > near.length) return accept(mine, null, now);
  const model = models[mode];
  recent = [...recent.filter(fresh), { at: now, all: readLetter(model, points).all }];
  const mean = model.letters.map((_, i) => recent.reduce((s, a) => s + a.all[i], 0) / recent.length), best = mean.indexOf(Math.max(...mean));
  accept(model.letters[best], mean[best], now);
}
// p is null for the visitor's own signs, which are matched by distance and have no percentage
function accept(sign, p, now) {
  if (p !== null && p < prefs.sure) { held = { sign: '', since: 0, used: false }; progress(0); label('', target ? `Try ${target}: ${how(target)}` : ''); status(`Not sure yet. Hold the ${mode === 'letters' ? 'letter' : 'number'} still and face your palm as in the pictures.`); return; }
  if (held.sign !== sign) held = { sign, since: now, used: false };
  label(sign, target && sign !== target ? `You are aiming for ${target}: ${how(target)}` : p === null ? 'Your sign' : `${Math.round(p * 100)}% sure`);
  const k = Math.min(1, (now - held.since) / HOLD);
  progress(held.used ? 1 : k);
  if (held.used) return;
  if (k < 1) return status(`Hold ${sign} still`);
  held.used = true;
  if (target) { status(sign === target ? `Yes, that is ${target}` : `That looks like ${sign}, not ${target}`); if (sign === target) signal(); return; }
  const next = sign.length === 1 ? text + sign : `${text}${text && !text.endsWith(' ') ? ' ' : ''}${sign} `;
  if (next.length > MAX) return status('The line is full. Save it to history or clear it to go on.');
  setText(next); signal(); visit.signs++; if (p !== null) { visit.sum += p; visit.rated++; } showVisit();
  status(`Added ${sign}. Lower your hand to sign it again.`);
}
let audio;
function signal() {
  if (prefs.buzz) navigator.vibrate?.(60);
  if (!prefs.sound) return;
  audio ||= new AudioContext(); const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.frequency.value = 660; g.gain.setValueAtTime(.15 * prefs.volume, t); g.gain.linearRampToValueAtTime(0, t + .12); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .13);
}
$('mode').addEventListener('change', (e) => { mode = e.target.value; target = ''; forget(); mark(); if (stream) status(mode === 'numbers' ? 'Sign a number from 0 to 9' : 'Sign a letter'); });

/* The visitor's own signs: [{ name, shots: [21 points, …] }] */
let mySigns = load('signs', []), known = [], take = null;
const teachButton = $('teach').querySelector('button');
const learnSigns = () => { known = mySigns.flatMap((s) => s.shots.flatMap((p) => [p, mirror(p)]).map((p) => ({ name: s.name, f: describe(models.letters, p) }))); };
function ownSign(points) {
  if (!known.length) return '';
  const f = describe(models.letters, points); let name = '', best = NEAR;
  for (const s of known) { const d = gap(f, s.f); if (d < best) { best = d; name = s.name; } }
  return name;
}
const teach = (t) => { if ($('teachStatus').textContent !== t) $('teachStatus').textContent = t; if (stream) status(t); };
$('teach').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (take) return endTake('Recording cancelled. Nothing was saved.');
  let name = $('signName').value.trim().replace(/\s+/g, ' ');
  if (!name) { teach('Give the sign a name first.'); $('signName').focus(); return; }
  if (name.length === 1) name = name.toUpperCase();
  const same = mySigns.find((s) => s.name.toLowerCase() === name.toLowerCase()); if (same) name = same.name;
  if (!stream) { teach('Starting the camera'); await startCamera(); }
  if (!stream) return teach($('status').textContent || 'The camera is off, so nothing was recorded.');
  demo++; target = ''; mark(); forget(); $('signName').blur(); reveal('stage');
  take = { name, shots: [], from: performance.now() + 3000, last: 0 };
  teachButton.textContent = 'Cancel recording';
});
function record(points, now) {
  const wait = Math.ceil((take.from - now) / 1000);
  if (wait > 0) { label(take.name, 'Get your hand ready'); return teach(`Recording ${take.name} in ${wait}`); }
  label(take.name, 'Hold still'); progress(take.shots.length / 10); teach(points ? `Recording ${take.name}. Hold still.` : 'Show one hand to the camera');
  if (points && now - take.last > 140) { take.last = now; take.shots.push(points); }
  if (take.shots.length >= 10) return finishTake();
  if (now - take.from > 9000) endTake('No hand was seen for long enough, so nothing was saved. Try again with better light.');
}
function finishTake() {
  const { name, shots: raw } = take, f = raw.map((p) => describe(models.letters, p)), middle = f[0].map((_, i) => f.map((x) => x[i]).sort((a, b) => a - b)[5]);
  const steady = raw.filter((_, i) => gap(f[i], middle) < NEAR);
  if (steady.length < 7) return endTake('Your hand moved too much to learn one shape, so nothing was saved. Try again and hold it still.');
  const clash = ownSign(steady[steady.length >> 1]);
  const shots = steady.map((p) => { const [x, y, z] = p[0], k = Math.max(...[5, 9, 13, 17].map((i) => Math.hypot(p[i][0] - x, p[i][1] - y))) || 1; return p.map((q) => [(q[0] - x) / k, (q[1] - y) / k, (q[2] - z) / k].map((v) => +v.toFixed(3))); });
  const old = mySigns.find((s) => s.name === name), next = old ? mySigns.map((s) => (s === old ? { name, shots: [...s.shots, ...shots].slice(-30) } : s)) : [...mySigns, { name, shots }];
  if (!save('signs', next)) return endTake('This browser would not save the sign. Its storage may be full or turned off.');
  mySigns = next; learnSigns(); showSigns(); $('signName').value = '';
  endTake(`Saved ${name}. ${clash && clash !== name ? `It looks a lot like ${clash}, so the two may be mixed up.` : 'Sign it to the camera to try it.'}`);
}
function endTake(message) { take = null; forget(); label('', ''); teachButton.textContent = 'Record sign'; $('teachStatus').textContent = message; if (stream) status(message); }
function thumb(points) { const c = el('canvas', { width: 240, height: 240 }); c.setAttribute('aria-hidden', 'true'); drawHand(c.getContext('2d'), fit(points, 240, 240, .1)); return c; }
function button(text, about, act) { const b = el('button', { type: 'button', textContent: text }); b.setAttribute('aria-label', `${text} ${about}`); b.addEventListener('click', act); return b; }
function showSigns() {
  $('noSigns').hidden = !!mySigns.length;
  $('signs').replaceChildren(...mySigns.map((s) => el('li', {}, thumb(mirror(s.shots[s.shots.length >> 1])), el('b', { textContent: s.name }),
    button('Practise', s.name, () => { target = s.name; mark(); forget(); status(stream ? `Sign ${s.name}` : `Start the camera to practise ${s.name}`); reveal('stage'); }),
    button('Delete', s.name, () => { if (!confirm(`Delete your sign “${s.name}”?`)) return; mySigns = mySigns.filter((x) => x !== s); save('signs', mySigns); if (target === s.name) target = ''; learnSigns(); showSigns(); $('teachStatus').textContent = `Deleted ${s.name}.`; }))));
}

/* Cards: letters, numbers and words */
let kind = 'letters', only = 'all';
const FILTERS = { letters: ['all', 'easy', 'medium', 'hard'], numbers: [], words: ['all', 'greetings', 'questions', 'everyday'] };
const NOTES = {
  letters: 'Choose a letter to practise it. With the camera on, the page tells you when it sees it. The count is how many test photos of that letter the model read correctly.',
  numbers: 'Choose a number to practise it. The count is how many test photos of that number the model read correctly.',
  words: 'Each picture shows the hand shape to start from, and the text says how to move it. The camera reads still hands only, so it cannot check these for you. You can save a word’s hand shape as your own sign.',
};
const cap = (s) => s[0].toUpperCase() + s.slice(1);
function mark() { document.querySelectorAll('#cards button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === target))); }
function cards() {
  const list = kind === 'letters' ? Object.entries(LETTERS).filter(([, v]) => only === 'all' || v[1] === only).map(([s, v]) => [s, s, v[0]])
    : kind === 'numbers' ? Object.entries(NUMBERS).map(([s, v]) => [s, s, v]) : Object.entries(WORDS).filter(([, v]) => only === 'all' || v[0] === only).map(([s, v]) => [s, v[1], v[2]]);
  $('kindNote').textContent = NOTES[kind];
  $('cards').className = kind;
  $('cards').replaceChildren(...list.map(([s, shape, note]) => {
    const n = scores[kind]?.[s], b = el('button', { type: 'button' }, thumb(hands[shape]), el('span', { className: 'r' }, el('b', { textContent: s }), ...(kind === 'words' ? [] : [el('span', { textContent: n ? `${n[0]} of ${n[1]}` : 'Not read' })])), el('span', { textContent: note }));
    b.dataset.s = s; b.addEventListener('click', () => choose(s, shape, note, n)); return el('li', {}, b);
  }));
  mark();
}
function choose(s, shape, note, read) {
  if (kind === 'words') {
    if (stream) stopCamera();
    demo++; target = ''; mark(); pose(shape, 260, s, note); setText(s.toUpperCase());
    if (!$('signName').value) $('signName').value = s;
    status(''); reveal('stage'); return;
  }
  target = target === s ? '' : s;
  if (target && mode !== kind) { mode = kind; $('mode').querySelector(`[value=${kind}]`).checked = true; }
  mark(); forget();
  if (!stream) { demo++; pose(shape, 260); status(!target ? '' : read ? `Start the camera to practise ${s}` : `${s} is a movement, so the camera cannot check it`); }
  else status(target ? (read ? `Sign ${s}: ${note}` : `${s} is a movement, so the camera cannot check it`) : 'Practice off. Signs join the word again.');
  if (target) reveal('stage');
}
function filters() {
  $('filter').hidden = !FILTERS[kind].length; only = 'all';
  $('filter').replaceChildren(el('legend', { textContent: 'Only' }), ...FILTERS[kind].map((f) => el('label', {}, el('input', { type: 'radio', name: 'only', value: f, checked: f === 'all' }), el('span', { textContent: cap(f) }))));
}
$('kind').addEventListener('change', (e) => { kind = e.target.value; filters(); cards(); });
$('filter').addEventListener('change', (e) => { only = e.target.value; cards(); });

/* History */
let saved = load('history', []);
const visit = { signs: 0, sum: 0, rated: 0, ms: 0, from: 0 };
function showVisit() {
  const ms = visit.ms + (visit.from ? performance.now() - visit.from : 0), s = Math.round(ms / 1000), time = s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`;
  $('visit').textContent = ms ? `This visit: ${visit.signs} ${visit.signs === 1 ? 'sign' : 'signs'} read in ${time} with the camera on.${visit.rated ? ` On average it was ${Math.round(100 * visit.sum / visit.rated)}% sure.` : ''}` : 'Words you save are listed here, newest first.';
}
function showHistory() {
  $('noHistory').hidden = !!saved.length; $('histActs').hidden = !saved.length;
  $('items').replaceChildren(...saved.map((h) => el('li', {}, el('b', { textContent: h.text }), el('time', { dateTime: h.at, textContent: new Date(h.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) }),
    el('div', {}, button('Speak', h.text, () => speak(h.text)), button('Delete', h.text, () => { saved = saved.filter((x) => x !== h); save('history', saved); showHistory(); })))));
}
$('keep').addEventListener('click', () => {
  const next = [{ at: new Date().toISOString(), text: text.trim() }, ...saved].slice(0, 200);
  if (!save('history', next)) return status('This browser would not save it. Its storage may be full or turned off.');
  saved = next; showHistory(); status('Saved to history');
});
const cell = (t) => `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
$('export').addEventListener('click', () => download('fingerspell-history.csv', `\ufefftime,text\r\n${saved.map((h) => `${h.at},${cell(h.text)}`).join('\r\n')}\r\n`));
$('wipe').addEventListener('click', () => { if (!confirm(`Delete everything in your history (${saved.length})?`)) return; saved = []; save('history', saved); showHistory(); });

/* Settings and voice */
const form = $('prefs');
function writePrefs() {
  for (const [k, v] of Object.entries(prefs)) { const f = form.elements[k]; if (f) f[typeof v === 'boolean' ? 'checked' : 'value'] = v; }
  $('rateOut').textContent = `${(+prefs.rate).toFixed(1)}×`; $('pitchOut').textContent = (+prefs.pitch).toFixed(1); $('volumeOut').textContent = `${Math.round(prefs.volume * 100)}%`;
  document.documentElement.toggleAttribute('data-dark', prefs.dark);
}
form.addEventListener('input', (e) => {
  const { name, type, checked, value } = e.target;
  prefs[name] = type === 'checkbox' ? checked : name === 'voice' ? value : +value;
  writePrefs(); $('setStatus').textContent = save('settings', prefs) ? '' : 'This browser would not save your settings. They last until you close the page.';
  if ((name === 'face' || name === 'body') && checked) { if (stream) loadExtras(); else $('setStatus').textContent = 'This starts when the camera is on.'; }
  if (name === 'sound' && checked) signal();
});
form.addEventListener('submit', (e) => e.preventDefault());
$('reset').addEventListener('click', () => { prefs = { ...DEFAULTS }; save('settings', prefs); writePrefs(); $('setStatus').textContent = 'Settings are back to normal. Your signs and history are untouched.'; });
$('buzzRow').hidden = !navigator.vibrate || !matchMedia('(pointer: coarse)').matches;
function voices() {
  const list = window.speechSynthesis?.getVoices() ?? []; if (!list.length) return;
  const rank = (v) => (v.lang.startsWith('en') ? 0 : 1);
  $('voice').replaceChildren($('voice').options[0], ...[...list].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).map((v) => el('option', { value: v.voiceURI, textContent: `${v.name} (${v.lang})` })));
  $('voice').value = prefs.voice; if ($('voice').selectedIndex < 0) $('voice').value = '';
}
window.speechSynthesis?.addEventListener?.('voiceschanged', voices);
function speak(words, tell = status) {
  if (!('speechSynthesis' in window)) return tell('This browser cannot speak.');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(words.toLowerCase()), v = speechSynthesis.getVoices().find((x) => x.voiceURI === prefs.voice);
  if (v) u.voice = v; u.lang = v?.lang || 'en-US'; u.rate = prefs.rate; u.pitch = prefs.pitch; u.volume = prefs.volume;
  u.onerror = (e) => { if (!['interrupted', 'canceled'].includes(e.error)) tell('Your device could not speak. Check that it has a voice installed.'); };
  speechSynthesis.speak(u);
}
$('testVoice').addEventListener('click', () => speak('Hello. This is how your signs will sound.', (t) => { $('setStatus').textContent = t; }));

$('cam').addEventListener('click', startCamera);
$('play').addEventListener('submit', (e) => { e.preventDefault(); const w = $('word').value.trim(); if (!/[a-z0-9]/i.test(w)) return status('Type a word using letters or numbers.'); spell(w); });
$('space').addEventListener('click', () => { demo++; setText(text + ' '); });
$('back').addEventListener('click', () => { demo++; setText(text.slice(0, -1)); });
$('clear').addEventListener('click', () => { demo++; setText(''); });
$('say').addEventListener('click', () => speak(text));
$('copy').addEventListener('click', () => navigator.clipboard.writeText(text.trim()).then(() => status('Copied'), () => status('The browser blocked copying. Select the word and copy it by hand.')));
writePrefs(); voices(); showVisit(); showHistory();
try {
  const [h, shapes, letters, numbers, s, n] = await Promise.all(['hands', 'shapes', 'sign_model', 'number_model', 'scores', 'number_scores'].map((f) => fetch(`${f}.json`).then((r) => { if (!r.ok) throw new Error(f); return r.json(); })));
  hands = { ...h, ...shapes }; models = { letters, numbers }; scores = { letters: s, numbers: n };
  filters(); cards(); learnSigns(); showSigns(); setText('');
  if (calm.matches) { pose('V', 0); } else { pose('H', 0); spell('hello'); }
} catch (e) { console.warn(e); status('The sign models did not load. Check your connection and reload.'); $('cam').disabled = true; }
