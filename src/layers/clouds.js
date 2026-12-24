// Volumenwolken: plastische Körper (Abstandsfeld im Worker gerechnet) mit Streulicht, Selbst- und Bodenschatten,
// Niederschlagsvorhängen nur aus geliefertem Raster und örtlichem Aufleuchten bei gelieferten Blitzen.
// Gerechnet wird in ein eigenes, begrenztes Bild; eine ruhende Ansicht verfeinert sich über wenige Bilder und steht dann still.
// GRAFIK, KEINE MESSUNG: Form, Höhe und Dicke sind Gestaltung, keine Wetterdaten.
// Daten: { areas: [{ id?, center:[lon,lat], radiusKm, density 0..1, style?, bearingDeg? }], precipitation?: Raster (mm/h) }
import { validateCloudAreas, cloudViewFactor, cloudZoomFactor, lowerTier, bufferSize, stepBudget, resolveLight, curtainImage, heightScale, CLOUD_STYLES, CLOUD_TIERS } from './cloud-model.js';
import { createPool, flatState, guard, isWebGL2, reducedMotion, mercator, localMatrix, invert } from '../fx/gl.js';
import { activityOf } from '../fx/activity.js';
import { createGovernor, createGpuTimer } from '../fx/quality.js';
import { loadNoise, NOISE_SIZE } from '../fx/noise3d.js';
import { loadVolume, volumeKey, seedOf } from '../fx/cloud-volume.js';
import { getFlash, setCover, setRoofs } from '../fx/storm-bus.js';
import { MARCH_VS, MARCH_FS, BLIT_VS, BLIT_FS } from './cloud-shader.js';

const RAD = Math.PI / 180;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export function createCloudsLayerType() {
  return {
    slot: 'atmosphere',
    mount({ map, id, before, data, options, context }) {
      let areas = validateCloudAreas(data), rain = curtainImage(data?.precipitation), rainDirty = true;
      let opts = { style: 'cumulus', quality: 'auto', ...options }, ctx = context ?? {};
      let opacity = 1, visible = true, raf = 0, last = 0, clock = 0, version = 0, failed = false, noise = null, gone = false, frames = 0, lastFrame = 0;
      const volumes = new Map(); // Schlüssel -> { volume, texture }
      let gl, pool = null, res = null, timer = null, drawn = '', pending = 0, scene = '', info = { ms: null, marches: 0 };
      const governor = createGovernor(), activity = activityOf(map);
      const level = () => (opts.quality === 'auto' ? governor.level : CLOUD_TIERS[opts.quality] ? opts.quality : 'medium');
      // Während der Kamerabewegung eine Stufe sparsamer, danach wieder in voller Güte.
      const tier = () => (activity.moving ? lowerTier(CLOUD_TIERS[level()]) : CLOUD_TIERS[level()]);
      loadNoise().then((v) => { noise = v; if (!gone) map.triggerRepaint(); });

      const animating = () => visible && opacity > 0 && opts.animate === true && areas.length > 0 && !reducedMotion() && activity.active();
      const tick = (t) => {
        raf = 0;
        if (!animating()) return;
        if (t - last > 66) { clock += Math.min(0.1, (t - last) / 1000); last = t; map.triggerRepaint(); } // höchstens 15 Bilder/s
        raf = requestAnimationFrame(tick);
      };
      const run = () => { if (!raf && animating()) raf = requestAnimationFrame(tick); };
      const stop = () => { cancelAnimationFrame(raf); raf = 0; };
      const unsubscribe = activity.subscribe((on) => (on ? run() : stop()));

      function init() {
        const next = createPool(gl);
        try {
          const noise3 = next.texture(), rainMap = next.texture(), target = next.texture(), history = next.texture();
          pixelStore();
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, noise3);
          gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, 0, gl.RG, gl.UNSIGNED_BYTE, noise);
          for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT);
          for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
          for (const t of [rainMap, target, history]) {
            gl.bindTexture(gl.TEXTURE_2D, t);
            for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
            for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
          }
          // Mittelung über mehrere Bilder braucht feinere Abstufung als 8 Bit, wo der Browser sie anbietet.
          const half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
          res = { noise: noise3, rain: rainMap, target, history, half, fbo: next.framebuffer(), march: next.program(MARCH_VS, MARCH_FS), blit: next.program(BLIT_VS, BLIT_FS), width: 0, height: 0 };
          pool = next; timer = createGpuTimer(gl); rainDirty = true; frames = 0;
        } catch (error) { next.dispose(); res = null; failed = true; map.fire?.('error', { error }); }
      }
      function pixelStore() { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); }

      const styleOf = (area) => CLOUD_STYLES[area.style ?? opts.style] ?? CLOUD_STYLES.cumulus;
      const lightNow = () => resolveLight(opts.lighting ?? ctx.lighting, opts.sun ?? ctx.sun);
      const axisOf = (area) => { const turn = (area.bearingDeg ?? styleOf(area).turn) * RAD; return [Math.sin(turn), -Math.cos(turn)]; };

      /** Bestellt fehlende Wolkenkörper; bis zur Lieferung bleibt der bisherige Körper desselben Gebiets stehen. */
      const bodies = new Map(); // Gebiets-ID -> aktueller Schlüssel
      function order() {
        const light = lightNow(), size = CLOUD_TIERS[level()].size, wanted = new Set();
        for (const area of areas) {
          const st = styleOf(area), [ax, ay] = axisOf(area), [sx, sy, sz] = light.dir, step = (v) => Math.round(v * 20) / 20;
          const job = { style: st.body, seed: seedOf(area.id) % 100000, rise: Math.round(st.rise * heightScale(area.radiusKm) * 100) / 100, sun: [step(sx * ax + sy * ay), step(-sx * ay + sy * ax), Math.max(0.15, step(sz))], k: st.k, size };
          const key = volumeKey(job);
          wanted.add(key);
          if (volumes.has(key)) { if (volumes.get(key).volume) bodies.set(area.id, key); continue; }
          volumes.set(key, { volume: null, texture: null }); pending++;
          loadVolume(job).then((volume) => { pending--; const slot = volumes.get(key); if (gone || !slot) return; slot.volume = volume; bodies.set(area.id, key); version++; order(); map.triggerRepaint(); });
        }
        setRoofs(map, !visible ? [] : areas.filter((a) => !styleOf(a).high).map((a) => { const c = mercator(a.center), st = styleOf(a), radius = a.radiusKm * 1000 * c.unit; return { x: c.x, y: c.y, radius, top: radius * heightScale(a.radiusKm) * (st.base + st.rise * 0.22) }; }));
        const ids = new Set(areas.map((a) => a.id));
        for (const id of bodies.keys()) if (!ids.has(id)) bodies.delete(id);
        const used = new Set([...wanted, ...bodies.values()]);
        for (const [key, slot] of volumes) if (!used.has(key)) { if (slot.texture) dead.push(slot.texture); volumes.delete(key); }
      }
      const dead = []; // freizugebende Texturen; gelöscht wird nur mit gültigem Kontext

      function bodyTexture(slot) {
        if (slot.texture) return slot.texture;
        const { volume: v } = slot, t = gl.createTexture();
        pixelStore();
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, t);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, v.nx, v.ny, v.nz, 0, gl.RGBA, gl.UNSIGNED_BYTE, v.data);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
        return (slot.texture = t);
      }

      function uploadRain() {
        rainDirty = false;
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.bindTexture(gl.TEXTURE_2D, res.rain);
        const image = rain ?? { width: 1, height: 1, data: new Uint8Array(1) };
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, image.width, image.height, 0, gl.RED, gl.UNSIGNED_BYTE, image.data);
      }

      /** Liefert den Zeichenauftrag oder null, wenn das vorhandene Bild noch gilt. */
      function march(matrix) {
        const t = tier(), canvas = map.getCanvas(), flash = getFlash(map);
        const view = cloudViewFactor(map.getPitch(), opts.presence) * cloudZoomFactor(map.getZoom());
        const [width, height] = bufferSize(canvas.clientWidth, canvas.clientHeight, t, canvas.width / Math.max(1, canvas.clientWidth));
        const curtain = opts.curtains && rain ? Math.min(1, Math.max(0, (map.getPitch() - 12) / 22)) : 0, light = lightNow();
        // Position des Blitzes gehört in den Schlüssel: zwei gleich helle Blitze an verschiedenen Orten sind zwei Bilder.
        const still = [...matrix, width, height, version, opacity, view, curtain, light.dir, light.label, flash ? [flash.intensity, flash.x, flash.y] : 0, t.steps].join();
        if (still !== scene) { scene = still; frames = 0; } else if (clock === lastFrame && frames >= (activity.moving ? 1 : t.refine)) return null;
        frames++; lastFrame = clock; drawn = still;
        return () => draw({ matrix, t, view, width, height, curtain, light, flash });
      }

      function draw({ matrix, t, view, width, height, curtain, light, flash }) {
        while (dead.length) gl.deleteTexture(dead.pop());
        const [sx, sy, sz] = light.dir, throwX = sx / sz, throwY = sy / sz;
        const list = areas.map((area) => {
          const slot = volumes.get(bodies.get(area.id)), style = styleOf(area);
          if (!slot?.volume) return null;
          const c = mercator(area.center), radius = area.radiusKm * 1000 * c.unit, axis = axisOf(area), tall = heightScale(area.radiusKm), { box } = slot.volume;
          // Eigenes Koordinatensystem je Wolke: x zeigt in Abströmrichtung.
          const m = localMatrix(matrix, c.x, c.y, radius), local = Float64Array.from(m);
          for (let r = 0; r < 4; r++) { local[r] = m[r] * axis[0] + m[4 + r] * axis[1]; local[4 + r] = -m[r] * axis[1] + m[4 + r] * axis[0]; }
          const zb = style.base * tall, lo = [box.x0, box.y0, zb], hi = [box.x1, box.y1, zb + box.z1], sun = [sx * axis[0] + sy * axis[1], -sx * axis[1] + sy * axis[0], sz];
          // Bildausschnitt aus Wolkenkörper, Vorhang und Schattenwurf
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
          return { area, slot, style, c, radius, axis, local, lo, hi, zb, sun, depth: local[15], rect, pixels: Math.max(0, rect[2] - rect[0]) * Math.max(0, rect[3] - rect[1]) * width * height / 4 };
        }).filter((e) => e && e.rect[2] > e.rect[0] && e.rect[3] > e.rect[1] && e.pixels > 4)
          .sort((x, y) => y.pixels - x.pixels).slice(0, t.areas).sort((x, y) => y.depth - x.depth); // größte behalten, hinten zuerst
        const steps = stepBudget(list.map((e) => e.pixels), t), mid = map.getCenter(), at = mercator([mid.lng, mid.lat]), centre = matrix[3] * at.x + matrix[7] * at.y + matrix[15];

        if (rainDirty) uploadRain();
        if (width !== res.width || height !== res.height) {
          res.width = width; res.height = height; frames = 1;
          for (const tex of [res.target, res.history]) {
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texImage2D(gl.TEXTURE_2D, 0, res.half ? gl.RGBA16F : gl.RGBA8, width, height, 0, gl.RGBA, res.half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
          }
        }
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, res.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, res.target, 0);
        gl.viewport(0, 0, width, height);
        flatState(gl);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        const { p, u } = res.march, uv3 = (k, v) => gl.uniform3fv(u[k], v), f1 = (k, v) => gl.uniform1f(u[k], v);
        gl.useProgram(p); gl.bindVertexArray(null);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, res.rain); gl.uniform1i(u.u_rain, 1); gl.uniform1i(u.u_vol, 2);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, res.noise); gl.uniform1i(u.u_noise, 0);
        gl.uniform1i(u.u_steps, steps); gl.uniform1i(u.u_light, t.light);
        f1('u_shade', (ctx.dark === false ? 0.36 : 0.62) * light.ground); f1('u_time', clock); f1('u_frame', frames - 1);
        f1('u_near', Math.min(1, Math.max(0, (map.getZoom() - 6.9) / 1.4)));
        gl.uniform2f(u.u_jitter, (halton(frames, 2) - 0.5) * 2 / width, (halton(frames, 3) - 0.5) * 2 / height);
        uv3('u_sunColor', light.sun); uv3('u_sky', light.sky); uv3('u_bounce', light.bounce); uv3('u_haze', light.haze);
        for (const e of list) {
          const inverse = invert(e.local), { style, area, axis, c, radius } = e;
          if (!inverse) continue;
          const texture = bodyTexture(e.slot);
          gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, texture); gl.activeTexture(gl.TEXTURE0);
          gl.uniform4fv(u.u_rect, e.rect); gl.uniformMatrix4fv(u.u_inv, false, Float32Array.from(inverse));
          uv3('u_lo', e.lo); uv3('u_hi', e.hi); uv3('u_sun', e.sun); uv3('u_tint', style.tint); uv3('u_look', [style.relief, style.fine, style.shade]);
          f1('u_zb', e.zb); f1('u_k', style.k); f1('u_seed', (seedOf(area.id) % 97) / 97); f1('u_edge', style.k > 60 ? 0.020 : 0.045); f1('u_puff', style.puff); f1('u_curtain', style.high ? 0 : curtain);
          f1('u_shrink', (1 - area.density) * 0.035); f1('u_thin', 0.45 + 0.55 * area.density);
          f1('u_fog', Math.min(0.42, Math.max(0, e.depth / Math.max(1e-9, centre) - 1.15) * 0.22));
          gl.uniform2fv(u.u_axis, axis);
          if (rain) {
            const w = (rain.west + 180) / 360, x1 = (rain.east + 180) / 360;
            gl.uniform4f(u.u_rainUv, (c.x - w) / (x1 - w), c.y, radius / (x1 - w), radius);
            gl.uniform2f(u.u_rainY, rain.north * RAD, rain.south * RAD);
          }
          f1('u_opacity', view * opacity * style.alpha);
          const lit = flash && flash.intensity > 0, fx = lit ? (flash.x - c.x) / radius : 9, fy = lit ? (flash.y - c.y) / radius : 9;
          f1('u_flash', lit ? flash.intensity : 0);
          gl.uniform3f(u.u_flashPos, fx * axis[0] + fy * axis[1], -fx * axis[1] + fy * axis[0], e.zb + (e.hi[2] - e.zb) * 0.26);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        // Neues Bild in den ruhenden Bestand mitteln; bei bewegten Wolken bleibt ein kurzes Gedächtnis.
        const keep = opts.animate && frames > 5 ? 0.2 : 1 / frames;
        gl.bindTexture(gl.TEXTURE_2D, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, res.history, 0);
        if (keep >= 1) gl.disable(gl.BLEND); else { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, keep); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); }
        gl.useProgram(res.blit.p); gl.bindTexture(gl.TEXTURE_2D, res.target); gl.uniform1i(res.blit.u.u_image, 0); gl.uniform1f(res.blit.u.u_blur, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        info = { ...info, marches: info.marches + 1, width, height, steps, areas: list.length };
        if (frames < t.refine && !activity.moving) map.triggerRepaint();
      }

      const custom = {
        id, type: 'custom', renderingMode: '3d',
        onAdd(_map, context2) { gl = context2; pool = res = null; drawn = scene = ''; failed = false; for (const v of volumes.values()) v.texture = null; dead.length = 0; },
        prerender(_gl, args) {
          if (!visible || opacity <= 0 || failed || !noise || !areas.length || !isWebGL2(gl)) return;
          guard(gl, () => {
            if (!res) init();
            if (!res) return;
            const job = march(args.defaultProjectionData.mainMatrix);
            if (job) timer.measure(job, (ms) => {
              if (gone) return;
              info.ms = ms;
              if (opts.quality === 'auto' && governor.sample(ms, performance.now())) { order(); map.triggerRepaint(); }
            });
          });
        },
        render() {
          if (!visible || opacity <= 0 || !res || !drawn || !areas.length) { setCover(map, null); return; }
          guard(gl, () => {
            flatState(gl);
            gl.useProgram(res.blit.p); gl.bindVertexArray(null);
            gl.bindTexture(gl.TEXTURE_2D, res.history);
            gl.uniform1i(res.blit.u.u_image, 0); gl.uniform2f(res.blit.u.u_texel, 1 / res.width, 1 / res.height);
            gl.uniform1f(res.blit.u.u_blur, Math.max(0, 1 - (frames - 1) / 5)); // einzelne Bilder entkörnen, verfeinerte unverändert zeigen
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            setCover(map, res.history);
          });
        },
        onRemove() { setCover(map, null); setRoofs(map, []); timer?.close(); for (const v of volumes.values()) if (v.texture) { gl.deleteTexture(v.texture); v.texture = null; } while (dead.length) gl.deleteTexture(dead.pop()); pool?.dispose(); pool = res = timer = null; drawn = scene = ''; },
      };
      map.addLayer(custom, before);
      order(); run();
      const release = () => { gone = true; stop(); unsubscribe(); };
      return {
        layerIds: [id], selectable: [],
        stats: () => ({ ...info, quality: opts.quality, level: level(), changes: governor.changes, measuredBy: timer?.source ?? null, animating: raf !== 0, objects: (pool?.count ?? 0) + [...volumes.values()].filter((v) => v.texture).length, pending, refined: frames, refineTarget: tier().refine }),
        setVisible(v) { visible = v; v ? run() : stop(); order(); map.triggerRepaint(); },
        setOpacity(k) { opacity = k; k > 0 ? run() : stop(); map.triggerRepaint(); },
        context(next) { if (next.dark !== ctx.dark || next.lighting !== ctx.lighting || next.sun !== ctx.sun) { version++; ctx = next; order(); map.triggerRepaint(); } ctx = next; },
        update(next, o) { areas = validateCloudAreas(next); rain = curtainImage(next?.precipitation); rainDirty = true; opts = { style: 'cumulus', quality: 'auto', ...o }; version++; order(); stop(); run(); map.triggerRepaint(); },
        detach() { release(); timer?.close(); },
        remove() { release(); if (map.getLayer(id)) map.removeLayer(id); },
      };
    },
  };
}
