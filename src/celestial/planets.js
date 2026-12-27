// Helle Planeten: Bahnelemente der JPL (Näherung 1800–2050), Fehler am Himmel unter etwa 0,2°.
const RAD = Math.PI / 180;
// a, e, i, L, ϖ, Ω bei J2000; darunter die Änderung je Jahrhundert
const ORBITS = {
  earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  Merkur: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  Venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  Mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  Jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  Saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
};
const LOOK = { Merkur: [-0.3, 0.9], Venus: [-4.4, 0.55], Mars: [-1.5, 1.7], Jupiter: [-9.4, 0.7], Saturn: [-8.9, 0.95] }; // Grundhelligkeit, Farbindex
function heliocentric(name, T) {
  const [a, e, i, L, w, O] = ORBITS[name][0].map((v, k) => v + ORBITS[name][1][k] * T), M = (((L - w) % 360) + 540) % 360 - 180; let E = M * RAD;
  for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - M * RAD) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), o = (w - O) * RAD, n = O * RAD, t = i * RAD, c = Math.cos, s = Math.sin;
  return [(c(o) * c(n) - s(o) * s(n) * c(t)) * x + (-s(o) * c(n) - c(o) * s(n) * c(t)) * y, (c(o) * s(n) + s(o) * c(n) * c(t)) * x + (-s(o) * s(n) + c(o) * c(n) * c(t)) * y, s(o) * s(t) * x + c(o) * s(t) * y];
}
/** → [{ name, ra, dec, mag, bv }] */
export function planetsAt(time) {
  const T = (new Date(time).getTime() / 864e5 - 10957.5) / 36525, earth = heliocentric('earth', T), e = 23.43928 * RAD;
  return Object.keys(LOOK).map((name) => {
    const p = heliocentric(name, T), [x, y, z] = p.map((v, i) => v - earth[i]), Y = y * Math.cos(e) - z * Math.sin(e), Z = y * Math.sin(e) + z * Math.cos(e), away = Math.hypot(x, y, z);
    return { name, ra: Math.atan2(Y, x) / RAD, dec: Math.asin(Z / away) / RAD, mag: LOOK[name][0] + 5 * Math.log10(Math.hypot(...p) * away), bv: LOOK[name][1] };
  });
}
