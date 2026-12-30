// Volumenwolken in einem eigenen, begrenzten Bild; ruhende Ansichten verfeinern sich und stehen dann still.
// GRAFIK, KEINE MESSUNG: Form, Höhe, Dicke und Bewegung sind Gestaltung.
import { validateCloudAreas, cloudViewFactor, cloudZoomFactor, lowerTier, bufferSize, stepBudget, resolveLight, nightReadable, curtainImage, heightScale, bodyName, CLOUD_STYLES, CLOUD_TIERS } from './cloud-model.js';
import { createPool, flatState, groundZ, guard, isWebGL2, reducedMotion, mercator, localMatrix, invert, shared, unshare } from '../fx/gl.js';
import { activityOf } from '../fx/activity.js';
import { frameMeter, governorOf, stillGovernorOf, createGpuTimer, MOVE_MS, MOVE_FENCE_MS } from '../fx/quality.js';
import { loadNoise, NOISE_SIZE } from '../fx/noise3d.js';
import { loadVolume, volumeKey, seedOf } from '../fx/cloud-volume.js';
import { createMotion, driftAt, motionHash, MOTION_PROFILES, WARP } from '../fx/cloud-motion.js';
import { drawGroundLight, groundProgram } from '../fx/ground-light.js';
import { getFlash, notifyBodies, setBodies } from '../fx/storm-bus.js';
import { follows, reprojection, settle, STEADY_FS } from '../fx/steady.js';
import { MARCH_VS, MARCH_FS, GLOW_FS, BLIT_VS, BLIT_FS } from './cloud-shader.js';

const RAD = Math.PI / 180;
/** Bewegtbilder dürfen die volle Stufe behalten, solange Wolke und Kartenbild deutlich im Zeitbudget bleiben. */
const FULL_MS = 4.5, DROP_MS = 7, FRAME_MS = 11;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

function mount({ map, id, before, data, options, context }) {
  let areas = validateCloudAreas(data), rain = curtainImage(data?.precipitation), rainDirty = true;
  let opts = { style: 'cumulus', quality: 'auto', ...options }, ctx = context ?? {};
  let opacity = 1, visible = true, raf = 0, last = 0, clock = 0, amount = 1, version = 0, painted = -1, failed = false, noise = null, gone = false, frames = 0, frames0 = 0, lastFrame = '';
  const volumes = new Map(); // Schlüssel -> { volume, texture }
  let gl, pool = null, res = null, timer = null, drawn = '', pending = 0, scene = '', lit = '', info = { ms: null, marches: 0, glows: 0, updates: 0 };
  const governor = governorOf(map), rest = stillGovernorOf(map), meter = frameMeter(map), activity = activityOf(map);
  /** Stufe des ruhenden Bildes; sie bestimmt auch die Feinheit der Wolkenkörper. In Bewegung darf die Automatik gröber rechnen. */
  const auto = () => opts.quality === 'auto', level = () => (auto() ? rest.level : CLOUD_TIERS[opts.quality] ? opts.quality : 'medium');
  let full = false, was = false; // volle Stufe auch in Bewegung; je Bewegung höchstens einmal nach unten
  const tier = () => {
    const own = CLOUD_TIERS[level()];
    if (!activity.moving || full) return own;
    const low = lowerTier(own), move = auto() ? CLOUD_TIERS[governor.level] : low;
    return { ...(move.pixels < low.pixels ? move : low), light: own.light }; // gleiche Lichtproben: sonst änderte die Wolke beim Anfassen ihre Helligkeit
  };
  const shift = () => { if (activity.moving && !was) full = info.ms !== null && info.ms < FULL_MS && (meter.cost ?? Infinity) < FRAME_MS; was = activity.moving; };
  loadNoise().then((v) => { noise = v; if (!gone) map.triggerRepaint(); });

  const profile = () => MOTION_PROFILES[reducedMotion() ? 'static' : opts.motion ?? (opts.animate === false ? 'static' : 'calm')] ?? MOTION_PROFILES.calm;
  const fixed = () => Number.isFinite(opts.motionTime);
  const now = () => (fixed() ? opts.motionTime : clock);
  const reach = () => (fixed() ? profile().amount || 1 : amount);
  // Höchstens ein Viertel der Zeit für Wolkenbilder. Zweimal zu langsam: Die Wolke ruht und versucht es später erneut.
  let slow = 0, again = 0, wait = 2000;
  const resting = () => slow > 1, interval = () => Math.max(1000 / (profile().rate || 1), Math.min(560, Math.max((info.ms ?? 0) * 4, (meter.cost ?? 0) * 2)));
  const judge = (ms) => {
    info.ms = ms; if (activity.moving && ms > DROP_MS) full = false; slow = ms > 140 ? slow + 1 : 0; clearTimeout(again);
    if (resting()) { wait = Math.min(60000, wait * 2); again = setTimeout(() => { slow = 1; run(); }, wait); } else if (!slow) wait = 2000;
    run();
  };
  // 0.10.5: Eigenbewegung nur, wenn wenigstens ein Wolkengebiet im Bild liegen kann. Bisher lief die Schleife auch,
  // wenn alle Wolken außerhalb lagen, und rechnete leere Vollbild-Durchgänge. Rand wie in GewitterRadar: Ausschnitt plus
  // 30 % je Seite, dazu Radius plus 60 km der Wolke; geneigte Karte zählt die Fläche bis zum Horizont.
  const inView = () => {
    const b = map.getBounds?.(); if (!b) return true;
    const mx = (b.getEast() - b.getWest()) * 0.3, my = (b.getNorth() - b.getSouth()) * 0.3;
    const w = b.getWest() - mx, e = b.getEast() + mx, s = b.getSouth() - my, n = b.getNorth() + my;
    return areas.some(({ center: [lon, lat], radiusKm }) => { const dLat = (radiusKm + 60) / 111, dLon = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180)); return lon + dLon >= w && lon - dLon <= e && lat + dLat >= s && lat - dLat <= n; });
  };
  const animating = () => visible && opacity > 0 && !fixed() && profile().rate > 0 && areas.length > 0 && !resting() && activity.active() && inView();
  const tick = (t) => {
    raf = 0;
    if (!animating()) return;
    const dt = t - last;
    if (dt >= interval() && !activity.moving && (frames >= tier().refine || dt > 1500)) { // erst fertig verfeinern, dann bewegen
      const s = Math.min(0.3, dt / 1000), goal = profile().amount; // nach einer Pause wird nichts nachgeholt
      clock += s * profile().speed; amount += (goal - amount) * Math.min(1, s / 1.5); last = t; info.updates++;
      map.triggerRepaint();
    }
    raf = requestAnimationFrame(tick);
  };
  const run = () => { if (!raf && animating()) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const unsubscribe = activity.subscribe((on) => (on ? run() : stop()));
  const onSettle = () => run(); // nach dem Verschieben wieder anlaufen, falls Wolken ins Bild kamen
  map.on('moveend', onSettle);

  function init() {
    const next = createPool(gl);
    try {
      const noise3 = volumeTexture('noise', [NOISE_SIZE, NOISE_SIZE, NOISE_SIZE], gl.RG8, gl.RG, noise, gl.REPEAT), rainMap = next.texture(), [target, depth, history, light, ...views] = Array.from({ length: 8 }, () => next.texture());
      for (const t of [rainMap, target, depth, history, light, ...views]) {
        gl.bindTexture(gl.TEXTURE_2D, t);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      }
      const half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      // past: Bild der bewegten Ansicht, glow: gemitteltes Blitzlicht; beide wechseln zwischen zwei Texturen
      const turn = ([a, b]) => ({ front: a, back: b, matrix: null, unit: 1, count: 0, live: false, key: '' });
      res = { noise: noise3, rain: rainMap, target, depth, history, light, half, sizes: new Map(), past: turn(views), flash: turn(views.slice(2)), clean: null, flow: false, steady: half ? next.program(BLIT_VS, STEADY_FS) : null, fbo: next.framebuffer(), march: next.program(MARCH_VS, MARCH_FS), blit: next.program(BLIT_VS, BLIT_FS), glow: null, warp: new Map() };
      pool = next; timer = createGpuTimer(gl); governor.budget(timer.source.startsWith('GPU') ? MOVE_MS : MOVE_FENCE_MS); rainDirty = true; frames = 0; lit = '';
    } catch (error) { next.dispose(); res = null; failed = true; map.fire?.('error', { error }); }
  }
  function pixelStore() { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); }

  const styleOf = (area) => CLOUD_STYLES[area.style ?? opts.style] ?? CLOUD_STYLES.cumulus;
  const lightNow = () => nightReadable(resolveLight(opts.lighting ?? ctx.lighting, opts.sun ?? ctx.sun, ctx.moon), opts.nightLight);
  const axisOf = (area) => { const turn = (area.bearingDeg ?? styleOf(area).turn) * RAD; return [Math.sin(turn), -Math.cos(turn)]; };

  const bodies = new Map(); // Gebiets-ID -> aktueller Schlüssel
  function order() {
    const light = lightNow(), size = CLOUD_TIERS[level()].size, wanted = new Set();
    for (const area of areas) {
      const st = styleOf(area), [ax, ay] = axisOf(area), [sx, sy, sz] = light.dir, step = (v) => Math.round(v * 20) / 20;
      const job = { style: bodyName(st, area.form), seed: seedOf(area.id) % 100000, rise: Math.round(st.rise * heightScale(area.radiusKm) * 100) / 100, sun: [step(sx * ax + sy * ay), step(-sx * ay + sy * ax), Math.max(0.15, step(sz))], k: st.k, size, relief: st.relief };
      const key = volumeKey(job);
      wanted.add(key);
      if (volumes.has(key)) { if (volumes.get(key).volume) bodies.set(area.id, key); continue; }
      volumes.set(key, { key, volume: null, texture: null }); pending++;
      loadVolume(job).then((volume) => { pending--; const slot = volumes.get(key); if (gone || !slot) return; slot.volume = volume; bodies.set(area.id, key); version++; order(); notifyBodies(map); map.triggerRepaint(); });
    }
    const ids = new Set(areas.map((a) => a.id));
    for (const id of bodies.keys()) if (!ids.has(id)) { bodies.delete(id); moves.delete(id); }
    const used = new Set([...wanted, ...bodies.values()]);
    for (const [key, slot] of volumes) if (!used.has(key)) { if (slot.texture) unshare(gl, key); volumes.delete(key); }
  }
  const moves = new Map(); // Gebiets-ID -> { key, motion, field, at }

  const wrap3 = (mode) => { for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, mode); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR); };
  const volumeTexture = (key, [nx, ny, nz], internal, format, data, mode, mips) => shared(gl, key, () => {
    const t = gl.createTexture();
    pixelStore(); gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texImage3D(gl.TEXTURE_3D, 0, internal, nx, ny, nz, 0, format, gl.UNSIGNED_BYTE, data);
    wrap3(mode);
    if (mips) { gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_3D); } // grobe Stufen = weit gestreutes Licht
    return t;
  });
  function bodyTexture(slot) {
    const { volume: v } = slot;
    if (!slot.texture) { gl.activeTexture(gl.TEXTURE2); slot.texture = volumeTexture(slot.key, [v.nx, v.ny, v.nz], gl.RGBA8, gl.RGBA, v.data, gl.CLAMP_TO_EDGE, true); }
    return slot.texture;
  }

  function motionOf(e) {
    const key = `${e.area.id}|${e.slot.volume.nx}|${e.slot.volume.nz}`;
    let m = moves.get(e.area.id);
    if (m?.key !== key) moves.set(e.area.id, (m = { key, motion: createMotion(seedOf(e.area.id) % 100000, e.slot.volume.box), at: null }));
    const at = `${now()}|${reach()}|${e.style.move}`;
    if (m.at !== at) { m.field = m.motion.at(now() * e.style.pace, reach() * e.style.move); m.at = at; }
    return m;
  }
  function warpTexture(e) {
    const m = motionOf(e);
    let w = res.warp.get(e.area.id);
    gl.activeTexture(gl.TEXTURE3);
    if (!w) {
      w = { texture: pool.texture(), prior: pool.texture(), key: '', at: null }; res.warp.set(e.area.id, w);
      for (const t of [w.texture, w.prior]) { gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, ...WARP); wrap3(gl.CLAMP_TO_EDGE); }
    }
    let flows = false; // liegt die Verformung des vorigen Bildes noch vor?
    if (w.key !== m.key || w.at !== m.at) {
      flows = w.key === m.key; [w.texture, w.prior] = [w.prior, w.texture]; Object.assign(w, { key: m.key, at: m.at });
      gl.bindTexture(gl.TEXTURE_3D, w.texture); pixelStore(); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, ...WARP, gl.RGBA, gl.FLOAT, m.field);
    }
    if (flows) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_3D, w.prior); gl.activeTexture(gl.TEXTURE3); }
    gl.bindTexture(gl.TEXTURE_3D, w.texture);
    return flows;
  }

  function uploadRain() {
    rainDirty = false;
    pixelStore();
    gl.bindTexture(gl.TEXTURE_2D, res.rain);
    const image = rain ?? { width: 1, height: 1, data: new Uint8Array(1) };
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, image.width, image.height, 0, gl.RED, gl.UNSIGNED_BYTE, image.data);
  }

  const middle = (m) => { const c = map.getCenter(), at = mercator([c.lng, c.lat]); return m[3] * at.x + m[7] * at.y + m[15]; };
  const ratio = () => map.getCanvas().width / Math.max(1, map.getCanvas().clientWidth);
  /** Legt eine Bildtextur in der gewünschten Größe an; gleiche Größe bleibt unangetastet. */
  function fit(texture, width, height) {
    const size = res.sizes.get(texture);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (size?.[0] === width && size[1] === height) return false;
    gl.texImage2D(gl.TEXTURE_2D, 0, res.half ? gl.RGBA16F : gl.RGBA8, width, height, 0, gl.RGBA, res.half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    res.sizes.set(texture, [width, height]);
    return true;
  }

  /** Verrechnet ein neues Rohbild mit dem lagerichtig übernommenen Vorbild aus `from` und legt es in `turn` ab. */
  function steady(turn, now, width, height, from, matrix, unit, { keep, clip, jitter = [0, 0], fine = 3 }) {
    fit(turn.back, width, height);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, turn.back, 0);
    gl.viewport(0, 0, width, height); gl.disable(gl.BLEND);
    const { p, u } = res.steady, rows = from?.matrix ? reprojection(matrix, from.matrix, unit) : null;
    gl.useProgram(p);
    [now, res.depth, rows ? from.texture : now].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.uniform1i(u.u_now, 0); gl.uniform1i(u.u_depth, 1); gl.uniform1i(u.u_old, 2); gl.activeTexture(gl.TEXTURE0);
    gl.uniform4fv(u['u_re[0]'], new Float32Array(rows ? rows.flat() : 12)); gl.uniform2fv(u.u_oldSize, rows ? res.sizes.get(from.texture) : [1, 1]);
    gl.uniform1f(u.u_keep, keep); gl.uniform1f(u.u_clip, clip); gl.uniform1f(u.u_fine, fine); gl.uniform2fv(u.u_jitter, jitter);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    Object.assign(turn, { front: turn.back, back: turn.front, matrix: Float64Array.from(matrix), unit, live: true, count: rows ? turn.count + 1 : 1 });
  }

  function march(matrix) {
    shift();
    const same = (m) => !!m && m.every((v, i) => v === matrix[i]), shown = res.clean ?? (res.past.live ? res.past.matrix : null);
    // Der letzte Schritt einer Bewegung liegt schon im Stillstand; auch er übernimmt das vorige Bild.
    const step = res.half && !activity.moving && !!shown && !same(shown) && follows(matrix, shown, middle(matrix));
    const t = tier(), canvas = map.getCanvas(), flash = getFlash(map), moving = activity.moving || step;
    const view = cloudViewFactor(map.getPitch(), opts.presence) * cloudZoomFactor(map.getZoom());
    const [width, height] = bufferSize(canvas.clientWidth, canvas.clientHeight, t, ratio());
    const curtain = opts.curtains && rain ? Math.min(1, Math.max(0, (map.getPitch() - 12) / 22)) : 0, light = lightNow(), time = `${now()}|${reach()}`;
    const base = [...matrix, width, height, version, view, curtain, map.terrain ? 1 : 0].join();
    const still = [base, light.dir, light.label, light.exposure, fixed() ? time : '', t.steps].join();
    const job = { matrix, t, view, width, height, curtain, light, moving: moving && res.half };
    // Blitzlicht liegt in einem eigenen Bild und wird je Ereignis nur wenige Male gerechnet.
    const flashing = flash?.lights?.length > 0 && flash.intensity > 0, wanted = flashing ? `${base}|${flash.key}|${time}` : '';
    if (flashing && lit.split('#')[0] !== wanted) lit = `${wanted}#0`;
    const passes = Number(lit.split('#')[1] ?? 0), glow = flashing && passes < (moving ? 1 : 3) ? () => { draw({ ...job, flash, pass: passes }); lit = `${wanted}#${passes + 1}`; } : null;
    if (still !== scene || (!moving && !res.clean)) { if (!moving) handOver(same, width, height); scene = still; frames = 0; res.flow = false; } else if (time === lastFrame && frames >= (moving ? 1 : t.refine)) return glow;
    // Eigenbewegung der Wolke bei stehender Kamera: Das vorige Bild folgt ihr, statt zu überblenden.
    const flowing = job.moving === false && res.half && raf !== 0 && !!res.clean && frames >= t.refine && time !== lastFrame;
    frames++; lastFrame = time; drawn = still; painted = version;
    return () => { draw({ ...job, flowing }); glow?.(); if (step) map.triggerRepaint(); };
  }

  /** Neue Daten oder neues Licht bei ruhender Kamera: Das bisherige Bild bleibt stehen, bis das neue ruhig ist. */
  function handOver(same, width, height) {
    const { past, clean } = res;
    if (past.live && same(past.matrix)) return; // gerade angehalten: Das Bewegtbild bleibt stehen
    past.live = false;
    const size = res.sizes.get(res.history);
    if (!res.half || !clean || frames < 2 || !same(clean) || size?.[0] !== width || size[1] !== height) return;
    const shown = res.history; res.history = past.front; past.front = shown;
    Object.assign(past, { matrix: clean, live: true, count: 0 });
  }

  function placed() {
    return areas.map((area) => {
      const slot = volumes.get(bodies.get(area.id)), style = styleOf(area);
      if (!slot?.volume) return null;
      const c = mercator(area.center), radius = area.radiusKm * 1000 * c.unit, tall = heightScale(area.radiusKm), { box } = slot.volume, zb = style.base * tall;
      return { area, slot, style, c, radius, axis: axisOf(area), ground: groundZ(map, area.center), zb, lo: [box.x0, box.y0, zb], hi: [box.x1, box.y1, zb + box.z1] };
    }).filter(Boolean);
  }
  setBodies(map, () => (visible && opacity > 0 ? placed().map((e) => ({ ...e, id: e.area.id, high: e.style.high, volume: e.slot.volume, texture: () => (res && gl ? bodyTexture(e.slot) : null) })) : []));

  function draw({ matrix, t, view, width, height, curtain, light, moving, flowing = false, flash = null, pass = 0 }) {
    const [sx, sy, sz] = light.dir, throwX = sx / sz, throwY = sy / sz;
    const list = placed().map((e) => {
      const { area, slot, c, radius, axis, lo, hi } = e;
      const m = localMatrix(matrix, c.x, c.y, radius, e.ground), local = Float64Array.from(m);
      for (let r = 0; r < 4; r++) { local[r] = m[r] * axis[0] + m[4 + r] * axis[1]; local[4 + r] = -m[r] * axis[1] + m[4 + r] * axis[0]; }
      const sun = [sx * axis[0] + sy * axis[1], -sx * axis[1] + sy * axis[0], sz];
      let x0 = 1, y0 = 1, x1 = -1, y1 = -1, behind = false;
      const cast = Math.min(2.2, Math.hypot(throwX, throwY) * hi[2]) / Math.max(1e-6, Math.hypot(throwX, throwY)), ox = -(throwX * axis[0] + throwY * axis[1]) * cast, oy = -(-throwX * axis[1] + throwY * axis[0]) * cast;
      for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const [z, qx, qy] of [[0, 0, 0], [hi[2], 0, 0], [0, ox, oy]]) {
        const X = x + qx, Y = y + qy, w = local[3] * X + local[7] * Y + local[11] * z + local[15];
        if (w <= 0) { behind = true; continue; }
        const px = (local[0] * X + local[4] * Y + local[8] * z + local[12]) / w, py = (local[1] * X + local[5] * Y + local[9] * z + local[13]) / w;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      if (behind) { x0 = y0 = -1; x1 = y1 = 1; }
      const rect = [Math.max(-1, x0), Math.max(-1, y0), Math.min(1, x1), Math.min(1, y1)];
      return { ...e, local, sun, depth: local[15], rect, pixels: Math.max(0, rect[2] - rect[0]) * Math.max(0, rect[3] - rect[1]) * width * height / 4 };
    }).filter((e) => e && e.rect[2] > e.rect[0] && e.rect[3] > e.rect[1] && e.pixels > 4 && e.depth < FAR * middle(matrix)) // 0.10.5: Wolken tief im Dunst (Nebel des Krieges) werden nicht gerechnet
      .sort((x, y) => y.pixels - x.pixels).slice(0, t.areas).sort((x, y) => y.depth - x.depth); // größte behalten, hinten zuerst
    if (flash) {
      // Nur beleuchtete Wolken und solche davor; alle übrigen blieben schwarz.
      const lit = list.map(({ c, radius, ground, axis, lo, hi }) => flash.lights.some((q) => { const fx = (q.x - c.x) / radius, fy = (q.y - c.y) / radius; return Math.hypot(...[fx * axis[0] + fy * axis[1], -fx * axis[1] + fy * axis[0], (q.z - ground) / radius].map((v, k) => Math.max(lo[k] - v, 0, v - hi[k]))) < 1.1; }));
      const over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], all = [...list];
      list.splice(0, list.length, ...all.filter((e, i) => lit[i] || all.some((o, k) => k < i && lit[k] && over(e.rect, o.rect))));
    }
    const steps = stepBudget(list.map((e) => e.pixels), t), centre = middle(matrix);

    if (rainDirty) uploadRain();
    const w2 = flash ? Math.ceil(width / 2) : width, h2 = flash ? Math.ceil(height / 2) : height;
    fit(flash ? res.light : res.target, w2, h2);
    if ((moving || flowing) && !flash) fit(res.depth, width, height);
    if (!moving && !flowing && !flash && fit(res.history, width, height)) frames = 1;
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, res.fbo);
    if (flash) res.glow ??= pool.program(MARCH_VS, GLOW_FS);
    const n = flash ? (moving ? res.flash.count % 16 : pass) + 1 : moving || flowing ? (res.past.count % 16) + 1 : frames, both = (moving || flowing) && !flash;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, flash ? res.light : res.target, 0);
    if (both) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, res.depth, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); }
    gl.viewport(0, 0, w2, h2);
    flatState(gl);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const { p, u } = flash ? res.glow : res.march, uv3 = (k, v) => gl.uniform3fv(u[k], v), f1 = (k, v) => gl.uniform1f(u[k], v);
    gl.useProgram(p); gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, res.rain); gl.uniform1i(u.u_rain, 1); gl.uniform1i(u.u_vol, 2); gl.uniform1i(u.u_warp, 3); if (!flash) gl.uniform1i(u.u_prior, 4);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, res.noise); gl.uniform1i(u.u_noise, 0);
    gl.uniform1i(u.u_steps, flash ? Math.max(24, Math.round(steps * 0.7)) : steps); gl.uniform1i(u.u_light, t.light);
    f1('u_shade', (ctx.dark === false ? 0.36 : 0.62) * light.ground); gl.uniform4fv(u.u_drift, driftAt(now())); f1('u_frame', n - 1);
    f1('u_near', Math.min(1, Math.max(0, (map.getZoom() - 6.9) / 1.4)));
    gl.uniform2f(u.u_jitter, (halton(n, 2) - 0.5) * 2 / w2, (halton(n, 3) - 0.5) * 2 / h2);
    if (flash) { uv3('u_flashColor', flash.color ?? [0.72, 0.74, 1.0]); f1('u_fall', 5.2); }
    uv3('u_sunColor', light.sun); uv3('u_sky', light.sky); uv3('u_bounce', light.bounce); uv3('u_haze', light.haze);
    for (const e of list) {
      const inverse = invert(e.local), { style, area, axis, c, radius } = e;
      if (!inverse) continue;
      const texture = bodyTexture(e.slot), warped = reach() > 0 && e.style.move > 0; let flows = false;
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, texture);
      if (warped) flows = warpTexture(e); else { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_3D, res.noise); }
      gl.activeTexture(gl.TEXTURE0); f1('u_move', warped ? 1 : 0); f1('u_fan', style.fan);
      if (!flash) {
        for (const [name, r] of [['u_xrow', 0], ['u_yrow', 1], ['u_wrow', 3]]) gl.uniform4fv(u[name], [r, r + 4, r + 8, r + 12].map((i) => e.local[i] / centre));
        f1('u_flow', flowing && flows ? 1 : 0);
        if (!flows) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_3D, res.noise); gl.activeTexture(gl.TEXTURE0); }
      }
      gl.uniform4fv(u.u_rect, e.rect); gl.uniformMatrix4fv(u.u_inv, false, Float32Array.from(inverse));
      uv3('u_lo', e.lo); uv3('u_hi', e.hi); uv3('u_sun', e.sun); uv3('u_tint', style.tint); uv3('u_look', [style.relief, style.fine, style.shade]);
      f1('u_zb', e.zb); f1('u_k', style.k); f1('u_seed', (seedOf(area.id) % 97) / 97); f1('u_edge', style.k > 60 ? 0.014 : 0.045); f1('u_puff', style.puff); f1('u_curtain', style.high ? 0 : curtain);
      f1('u_shrink', (1 - area.density) * 0.035); f1('u_thin', 0.45 + 0.55 * area.density);
      f1('u_fog', Math.min(0.42, Math.max(0, e.depth / Math.max(1e-9, centre) - 1.15) * 0.22));
      gl.uniform2fv(u.u_axis, axis);
      if (rain) {
        const w = (rain.west + 180) / 360, x1 = (rain.east + 180) / 360;
        gl.uniform4f(u.u_rainUv, (c.x - w) / (x1 - w), c.y, radius / (x1 - w), radius);
        gl.uniform2f(u.u_rainY, rain.north * RAD, rain.south * RAD);
      }
      f1('u_opacity', view * style.alpha);
      if (flash) {
        const v = new Float32Array(16);
        flash.lights.slice(0, 4).forEach((q, i) => { const fx = (q.x - c.x) / radius, fy = (q.y - c.y) / radius; v.set([fx * axis[0] + fy * axis[1], -fx * axis[1] + fy * axis[0], (q.z - e.ground) / radius, q.power], i * 4); });
        gl.uniform4fv(u['u_flash[0]'], v);
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (both) { gl.drawBuffers([gl.COLOR_ATTACHMENT0]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0); }
    if (flash) {
      info.glows++;
      if (res.half) { // mehrere Durchgänge mitteln; bei bewegter Kamera das Licht mitführen
        const f = res.flash, from = f.live && f.key === flash.key ? { texture: f.front, matrix: f.matrix } : null;
        steady(f, res.light, w2, h2, moving || pass > 0 ? from : null, matrix, centre, moving ? { keep: 0.35, clip: 1.6 } : { keep: 1 / (pass + 1), clip: 1e4 });
        f.key = flash.key;
      }
      if (pass < 2 && !activity.moving) map.triggerRepaint();
      return;
    }
    if (moving || flowing) {
      const { past, clean } = res, fresh = clean && !res.flow && (flowing || !past.live || settle(frames0, t.refine) > 0.5);
      const how = flowing ? { keep: 0.12, clip: 1.4 } : { keep: 0.2, clip: 1.1 };
      steady(past, res.target, ...bufferSize(map.getCanvas().clientWidth, map.getCanvas().clientHeight, CLOUD_TIERS[level()], ratio()), fresh ? { texture: res.history, matrix: clean } : past.live ? { texture: past.front, matrix: past.matrix } : null, matrix, centre, { ...how, jitter: [halton(n, 2) - 0.5, halton(n, 3) - 0.5] });
      if (flowing) res.flow = true; else { res.clean = null; res.flow = false; }
      info = { ...info, marches: info.marches + 1, width, height, steps, areas: list.length };
      return;
    }
    res.clean = Float64Array.from(matrix); frames0 = frames;
    const keep = raf && frames > 4 ? 0.24 : 1 / frames;
    gl.bindTexture(gl.TEXTURE_2D, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, res.history, 0);
    if (keep >= 1) gl.disable(gl.BLEND); else { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, keep); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); }
    gl.useProgram(res.blit.p); gl.bindTexture(gl.TEXTURE_2D, res.target); gl.uniform1i(res.blit.u.u_image, 0); gl.uniform1i(res.blit.u.u_other, 1); gl.uniform1f(res.blit.u.u_mix, 0); gl.uniform1f(res.blit.u.u_blur, 0); gl.uniform1f(res.blit.u.u_gain, 0); gl.uniform1f(res.blit.u.u_opacity, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    info = { ...info, marches: info.marches + 1, width, height, steps, areas: list.length };
    if (frames < t.refine && !activity.moving && list.length) map.triggerRepaint(); // 0.10.5: ein leeres Bild wird nicht verfeinert
  }

  const custom = {
    id, type: 'custom', renderingMode: '3d',
    onAdd(_map, context2) { gl = context2; pool = res = null; drawn = scene = lit = ''; failed = false; for (const v of volumes.values()) v.texture = null; },
    prerender(_gl, args) {
      meter.begin();
      if (!visible || opacity <= 0 || failed || !noise || !areas.length || !isWebGL2(gl)) return;
      guard(gl, () => {
        if (!res) init();
        if (!res) return;
        const job = march(args.defaultProjectionData.mainMatrix), moving = activity.moving;
        if (job) timer.measure(job, (ms) => {
          if (gone) return;
          judge(ms);
          if (auto() && (moving ? governor : rest).sample(ms, performance.now())) { order(); map.triggerRepaint(); }
        });
      });
    },
    render(_gl, args) {
      if (!visible || opacity <= 0 || !res || !drawn || !areas.length) return;
      guard(gl, () => {
        flatState(gl);
        const under = getFlash(map);
        if (under?.ground) drawGroundLight(gl, (res.wide ??= groundProgram(pool)), args.defaultProjectionData.mainMatrix, under.ground, under.spark); // Schein auf dem Gelände, unter den Wolken
        const { past, flash: glow } = res, share = past.live ? (res.clean && !res.flow ? settle(frames, tier().refine) : 0) : 1, [w, h] = res.sizes.get(share < 1 ? past.front : res.history) ?? [1, 1];
        if (share >= 1) past.live = false;
        gl.useProgram(res.blit.p); gl.bindVertexArray(null);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, share < 1 ? res.history : null); gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, share < 1 ? past.front : res.history);
        gl.uniform1i(res.blit.u.u_image, 0); gl.uniform1i(res.blit.u.u_other, 1); gl.uniform2f(res.blit.u.u_texel, 1 / w, 1 / h);
        gl.uniform1f(res.blit.u.u_mix, share < 1 ? share : 0);
        gl.uniform1f(res.blit.u.u_blur, share < 1 ? 0 : Math.max(0, 1 - (frames - 1) / 5)); // einzelne Bilder entkörnen, verfeinerte unverändert zeigen
        gl.uniform1f(res.blit.u.u_gain, 0); gl.uniform1f(res.blit.u.u_opacity, opacity);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const flash = getFlash(map);
        if (lit && flash?.intensity > 0) { // Licht addiert sich weich, ohne je eine Fläche auszubrennen
          const image = res.half ? glow.front : res.light, [lw, lh] = res.sizes.get(image) ?? [1, 1];
          gl.bindTexture(gl.TEXTURE_2D, image); gl.uniform2f(res.blit.u.u_texel, 1 / lw, 1 / lh); gl.uniform1f(res.blit.u.u_mix, 0); gl.uniform1f(res.blit.u.u_blur, 1); gl.uniform1f(res.blit.u.u_gain, flash.intensity * 1.6);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
      });
    },
    onRemove() { setBodies(map, null); timer?.close(); for (const v of volumes.values()) if (v.texture) { unshare(gl, v.key); v.texture = null; } if (res) unshare(gl, 'noise'); pool?.dispose(); pool = res = timer = null; drawn = scene = lit = ''; },
  };
  map.addLayer(custom, before);
  order(); run();
  const release = () => { gone = true; clearTimeout(again); stop(); unsubscribe(); map.off('moveend', onSettle); };
  return {
    layerIds: [id], selectable: [],
    stats: () => ({ ...info, quality: opts.quality, level: level(), moveLevel: auto() ? governor.level : null, changes: governor.changes + rest.changes, measuredBy: timer?.source ?? null, animating: raf !== 0, motion: profile().label, resting: profile().rate > 0 && resting(), motionTime: now(), motionHash: [...moves].map(([k, m]) => `${k}:${motionHash(m.field)}`).join(), objects: (pool?.count ?? 0) + [...volumes.values()].filter((v) => v.texture).length, pending, refined: !visible || painted === version ? frames : 0, refineTarget: tier().refine }),
    setVisible(v) { if (v !== visible) { visible = v; notifyBodies(map); } v ? run() : stop(); order(); map.triggerRepaint(); },
    setOpacity(k) { opacity = k; k > 0 ? run() : stop(); map.triggerRepaint(); },
    context(next) { if (next.dark !== ctx.dark || next.lighting !== ctx.lighting || next.sun !== ctx.sun || next.moon !== ctx.moon) { version++; ctx = next; order(); map.triggerRepaint(); } ctx = next; },
    update(next, o) { areas = validateCloudAreas(next); rain = curtainImage(next?.precipitation); rainDirty = true; if (o?.quality !== opts.quality) { info.ms = null; slow = 0; } opts = { style: 'cumulus', quality: 'auto', ...o }; version++; order(); notifyBodies(map); stop(); run(); map.triggerRepaint(); },
    detach() { release(); timer?.close(); },
    remove() { release(); if (map.getLayer(id)) map.removeLayer(id); },
  };
}
const FAR = 3.4; // Entfernung in Vielfachen der Kartenmitte; ab etwa 3 liegt eine Wolke schon im vollen Dunst (u_fog 0,42)
export const createCloudsLayerType = () => ({ slot: 'atmosphere', mount });
