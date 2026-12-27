// Draws a gloved hand from 21 landmarks onto a canvas.
const CHAINS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
export function drawHand(ctx, P, { glove = '#ffc72e', line = '#5b3b00', alpha = 1 } = {}) {
  const d = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]);
  const unit = Math.max(d(0, 9), d(0, 5), d(0, 17), d(5, 17) * 1.2), w = unit * .235, edge = Math.max(1.5, unit * .035);
  ctx.save(); ctx.globalAlpha = alpha; ctx.lineCap = ctx.lineJoin = 'round';
  const path = (ids) => { ctx.beginPath(); ids.forEach((i, k) => (k ? ctx.lineTo(P[i][0], P[i][1]) : ctx.moveTo(P[i][0], P[i][1]))); };
  const palm = () => {
    path([0, 1, 5, 9, 13, 17]); ctx.closePath();
    ctx.strokeStyle = line; ctx.lineWidth = w + edge * 2; ctx.stroke();
    ctx.strokeStyle = ctx.fillStyle = glove; ctx.lineWidth = w; ctx.stroke(); ctx.fill();
  };
  const finger = (ids, i) => {
    const k = i === 0 ? 1.08 : i === 4 ? .86 : 1;
    path(ids); ctx.strokeStyle = line; ctx.lineWidth = w * k + edge * 2; ctx.stroke();
    path(ids); ctx.strokeStyle = glove; ctx.lineWidth = w * k; ctx.stroke();
  };
  const palmZ = [0, 5, 9, 13, 17].reduce((s, i) => s + P[i][2], 0) / 5;
  const order = CHAINS.map((ids, i) => ({ ids, i, z: (P[ids[2]][2] + P[ids[3]][2]) / 2 })).sort((a, b) => b.z - a.z);
  order.filter((f) => f.z > palmZ + unit * .12).forEach((f) => finger(f.ids, f.i));
  palm();
  order.filter((f) => f.z <= palmZ + unit * .12).forEach((f) => finger(f.ids, f.i));
  ctx.restore();
}
export function fit(points, w, h, pad = .16) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), bw = Math.max(...xs) - x0, bh = Math.max(...ys) - y0;
  const s = Math.min(w * (1 - 2 * pad) / bw, h * (1 - 2 * pad) / bh);
  return points.map((p) => [(p[0] - x0 - bw / 2) * s + w / 2, (p[1] - y0 - bh / 2) * s + h / 2, p[2] * s]);
}
