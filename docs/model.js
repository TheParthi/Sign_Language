// Reads one ASL letter from 21 hand landmarks. A small neural network (96 and 48 units).
export const square = (landmarks, w, h) => landmarks.map((p) => [(p.x ?? p[0]) * w, (p.y ?? p[1]) * h, (p.z ?? p[2]) * w]);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function features(points) {
  let P = points.map((p) => p.map((v, i) => v - points[0][i]));
  const size = Math.max(...[5, 9, 13, 17].map((i) => Math.hypot(P[i][0], P[i][1]))) + 1e-6;
  P = P.map((p) => p.map((v) => v / size));
  const tips = [4, 8, 12, 16, 20], out = P.slice(1).flat();
  tips.forEach((a, i) => tips.slice(i + 1).forEach((b) => out.push(dist(P[a], P[b]))));
  [5, 6, 9, 10, 13, 14, 17, 18].forEach((b) => out.push(dist(P[4], P[b])));
  [[8, 5], [12, 9], [16, 13], [20, 17]].forEach(([a, b]) => out.push(dist(P[a], P[b])));
  return out;
}
export function readLetter(model, points) {
  let a = features(points).map((v, i) => (v - model.mean[i]) / model.std[i]);
  model.W.forEach((rows, layer) => {
    const last = layer === model.W.length - 1;
    a = rows.map((row, j) => { let s = model.b[layer][j]; for (let i = 0; i < row.length; i++) s += row[i] * a[i]; return last ? s : Math.max(0, s); });
  });
  const top = Math.max(...a), e = a.map((v) => Math.exp(v - top)), sum = e.reduce((x, y) => x + y, 0);
  const p = e.map((v) => v / sum), best = p.indexOf(Math.max(...p));
  return { letter: model.letters[best], p: p[best], all: p };
}
// Compares a hand with signs the visitor saved. Distances are measured in the letter model's own units.
// On 1,821 hand photos the same hold stayed within 0.26 and different signs started at about 0.44.
export const NEAR = 0.38;
export const mirror = (points) => points.map(([x, y, z]) => [-x, y, z]);
export const describe = (model, points) => features(points).map((v, i) => (v - model.mean[i]) / model.std[i]);
export const gap = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);
