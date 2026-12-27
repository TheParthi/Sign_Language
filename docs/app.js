import { drawHand, fit } from './hand.js';
import { readLetter, square } from './model.js';
const $ = (id) => document.getElementById(id);
const HOW = {
  A: 'Fist, thumb against the side', B: 'Fingers together, thumb across the palm', C: 'Hand curved like a C', D: 'Index up, the rest touch the thumb', E: 'Fingers curled onto the thumb', F: 'Index and thumb touch, three fingers up',
  G: 'Index and thumb point sideways', H: 'Two fingers point sideways', I: 'Little finger up', J: 'Little finger up, then draw a J', K: 'Two fingers up, thumb between them', L: 'Index up, thumb out', M: 'Three fingers over the thumb',
  N: 'Two fingers over the thumb', O: 'Fingertips meet the thumb', P: 'A K pointing down', Q: 'A G pointing down', R: 'Index and middle crossed', S: 'Fist, thumb across the front', T: 'Thumb between index and middle', U: 'Two fingers up, together',
  V: 'Two fingers up, apart', W: 'Three fingers up', X: 'Index bent like a hook', Y: 'Thumb and little finger out', Z: 'Index draws a Z in the air',
};
const ctx = $('view').getContext('2d'), W = 960, H = 720, HOLD = 700, SURE = 0.8;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let hands, model, text = '', demo = 0, target = '', tracker = null, stream = null, loop = 0, held = { letter: '', since: 0, used: false };

const status = (t) => { if ($('status').textContent !== t) $('status').textContent = t; };
function setText(t) { text = t.slice(0, 60); $('text').textContent = text; for (const b of ['back', 'say', 'copy', 'clear']) $(b).disabled = !text; $('space').disabled = !text || text.endsWith(' '); }
function label(l, how) { $('letter').textContent = l; $('how').textContent = how; }
const progress = (k) => { $('hold').style.transform = `scaleX(${k})`; };
const lerp = (a, b, t) => a.map((p, i) => p.map((v, j) => v + (b[i][j] - v) * t));
function paint(points) { ctx.fillStyle = '#0b2c75'; ctx.fillRect(0, 0, W, H); if (points) drawHand(ctx, points); }
const posed = (l) => fit(hands[l], W * .8, H).map((p) => [p[0] + W * .2, p[1], p[2]]);

let shown = null;
function pose(l, ms) {
  const from = shown, to = posed(l), id = demo, t0 = performance.now();
  shown = to; label(l, HOW[l]); $('view').setAttribute('aria-label', `A gloved hand signing ${l}`);
  if (!from || calm.matches) { paint(to); return; }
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

async function startCamera() {
  const b = $('cam');
  if (stream) return stopCamera();
  if (!navigator.mediaDevices?.getUserMedia) return status('This browser cannot use a camera here. Open the page over https in a current browser.');
  b.disabled = true; demo++;
  try {
    status('Waiting for camera permission');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
    $('video').srcObject = stream; await $('video').play();
    if (!tracker) {
      status('Loading the hand tracker, about 22 MB the first time');
      const { FilesetResolver, HandLandmarker } = await import('./vendor/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks('vendor/wasm');
      const make = (delegate) => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: 'vendor/hand_landmarker.task', delegate }, runningMode: 'VIDEO', numHands: 1 });
      try { tracker = await make('GPU'); } catch { tracker = await make('CPU'); }
    }
    if (!stream) return;
    setText(''); label('', ''); b.textContent = 'Stop camera'; status('Show one hand to the camera');
    if (innerWidth <= 860) $('stage').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'center' });
    watch();
  } catch (e) {
    const why = { NotAllowedError: 'Camera access is blocked. Allow it in your browser’s site settings, then try again.', NotFoundError: 'No camera was found on this device. You can still type a word to see it signed.', NotReadableError: 'Another app is using the camera. Close it and try again.' };
    if (!why[e.name]) console.warn(e);
    const opened = !!stream; stopCamera(); status(why[e.name] || (opened ? 'The hand tracker did not load. Check your connection and try again.' : 'The camera could not be started. Check its permission and that nothing else is using it.'));
  } finally { b.disabled = false; }
}
function stopCamera() {
  cancelAnimationFrame(loop); stream?.getTracks().forEach((t) => t.stop()); stream = null; $('video').srcObject = null;
  $('cam').textContent = 'Start camera'; progress(0); status(''); shown = null; pose(target || 'V', 0);
}
let recent = [], lastTime = -1;
function watch() {
  loop = requestAnimationFrame(watch);
  const v = $('video');
  if (v.currentTime === lastTime || !v.videoWidth) return;
  lastTime = v.currentTime;
  const now = performance.now(), r = tracker.detectForVideo(v, now);
  const k = Math.max(W / v.videoWidth, H / v.videoHeight), dw = v.videoWidth * k, dh = v.videoHeight * k, ox = (W - dw) / 2, oy = (H - dh) / 2;
  ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); ctx.drawImage(v, ox, oy, dw, dh);
  const lm = r.landmarks[0];
  if (lm) drawHand(ctx, lm.map((p) => [ox + p.x * dw, oy + p.y * dh, p.z * dw]), { alpha: .82 });
  ctx.restore();
  if (!lm) { recent = []; held = { letter: '', since: 0, used: false }; progress(0); label('', target ? `Try ${target}: ${HOW[target]}` : ''); status('Show one hand to the camera'); return; }
  recent.push(readLetter(model, square(lm, v.videoWidth, v.videoHeight)).all); if (recent.length > 6) recent.shift();
  const mean = recent[0].map((_, i) => recent.reduce((s, a) => s + a[i], 0) / recent.length), best = mean.indexOf(Math.max(...mean));
  accept(model.letters[best], mean[best], now);
}
function accept(letter, p, now) {
  if (p < SURE) { held = { letter: '', since: 0, used: false }; progress(0); label('', target ? `Try ${target}: ${HOW[target]}` : ''); status('Not sure yet. Hold the letter still and face your palm as in the pictures.'); return; }
  if (held.letter !== letter) held = { letter, since: now, used: false };
  label(letter, target && letter !== target ? `You are aiming for ${target}: ${HOW[target]}` : `${Math.round(p * 100)}% sure`);
  const k = Math.min(1, (now - held.since) / HOLD);
  progress(held.used ? 1 : k);
  if (k < 1) return status(`Hold ${letter} still`);
  if (held.used) return;
  held.used = true;
  if (target) { status(letter === target ? `Yes, that is ${target}` : `That looks like ${letter}, not ${target}`); return; }
  setText(text + letter); status(`Added ${letter}. Lower your hand to sign the same letter again.`);
}

function mark() { document.querySelectorAll('#letters button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === target))); }
function alphabet(scores) {
  for (const l of Object.keys(HOW)) {
    const li = document.createElement('li'), b = document.createElement('button'), c = document.createElement('canvas');
    b.type = 'button'; b.dataset.l = l; c.width = c.height = 240; c.setAttribute('aria-hidden', 'true');
    drawHand(c.getContext('2d'), fit(hands[l], 240, 240, .1));
    b.innerHTML = `<span class="r"><b>${l}</b><span>${scores[l] ? `${scores[l][0]} of ${scores[l][1]}` : 'Not read'}</span></span><span>${HOW[l]}</span>`;
    b.prepend(c);
    b.addEventListener('click', () => {
      target = target === l ? '' : l; mark(); held.used = false; held.since = performance.now();
      if (!stream) { demo++; pose(l, 260); status(target ? `Start the camera to practise ${l}` : ''); }
      else status(target ? (scores[l] ? `Sign ${l}: ${HOW[l]}` : `${l} is a movement, so the camera cannot check it`) : 'Practice off. Letters join the word again.');
      if (target) $('stage').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'center' });
    });
    li.append(b); $('letters').append(li);
  }
  mark();
}
$('cam').addEventListener('click', startCamera);
$('play').addEventListener('submit', (e) => { e.preventDefault(); const w = $('word').value.trim(); if (!/[a-z]/i.test(w)) return status('Type a word using the letters A to Z.'); spell(w); });
$('space').addEventListener('click', () => { demo++; setText(text + ' '); });
$('back').addEventListener('click', () => { demo++; setText(text.slice(0, -1)); });
$('clear').addEventListener('click', () => { demo++; setText(''); });
$('say').addEventListener('click', () => { if (!('speechSynthesis' in window)) return status('This browser cannot speak.'); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text.toLowerCase()); u.lang = 'en-US'; speechSynthesis.speak(u); });
$('copy').addEventListener('click', () => navigator.clipboard.writeText(text.trim()).then(() => status('Copied'), () => status('The browser blocked copying. Select the word and copy it by hand.')));
try {
  const [h, m, s] = await Promise.all(['hands', 'sign_model', 'scores'].map((n) => fetch(`${n}.json`).then((r) => { if (!r.ok) throw new Error(n); return r.json(); })));
  hands = h; model = m; alphabet(s); setText('');
  if (calm.matches) { pose('V', 0); } else { pose('H', 0); spell('hello'); }
} catch (e) { console.warn(e); status('The letter model did not load. Check your connection and reload.'); $('cam').disabled = true; }
