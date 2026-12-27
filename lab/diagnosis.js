// Gerätediagnose des Labors. Jede Zahl nennt ihre Herkunft; was ein Browser nicht verrät, steht als „nicht messbar“ da und wird nicht geschätzt.
import { PME_VERSION, QUALITY_LEVELS } from '../src/index.js';
const NONE = 'nicht messbar', dec = (v, d = 1) => (Number.isFinite(v) ? v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }) : null), mb = (v) => (Number.isFinite(v) ? `${dec(v / 1048576)} MB` : null);
const nav = navigator;

/** Gruppen mit Zeilen [Name, Wert]; Wert null = auf diesem Gerät nicht messbar. */
export function readDiagnosis(map) {
  const d = map.getDiagnostics(), f = d.frame ?? {}, c = d.layers.clouds, l = d.layers.lightning, r = d.layers.radar, gl = map.map?.painter?.context?.gl, g = gl && globalThis.PME_GL?.read(gl), n = map.getLightningCounts(), scene = map.getScene?.(), heap = performance.memory;
  return [
    ['Gemessen', [
      ['Bilder je Sekunde (in Bewegung)', f.fps ? dec(f.fps) : f.frameMs > 250 ? 'unter 4, Bilder dauern zu lange' : 'ruht, keine Bilder nötig'], ['Bildabstand: Mitte / langsamste 5 %', f.intervalMs ? `${dec(f.intervalMs)} / ${dec(f.intervalMsP95)} ms` : '–'],
      ['Rechenzeit je Kartenbild: Mitte / 95 %', f.frameMs ? `${dec(f.frameMs)} / ${dec(f.frameMsP95)} ms` : '–'], ...(c ? [['Wolkenbild', c.ms === null ? '–' : `${dec(c.ms)} ms (${c.measuredBy ?? '–'})`], ['Blitzlicht gerechnet', c.glows]] : [])]],
    ['Gewählt', [
      ...(c ? [['Wolkenstufe', `${QUALITY_LEVELS[c.level]}${c.quality === 'auto' ? ' (automatisch)' : ' (fest)'}`], ['Wolkenbild', c.width ? `${c.width} × ${c.height}` : '–'], ['Schritte / Gebiete', `${c.steps ?? '–'} / ${c.areas ?? '–'}`], ['Wolkenbewegung', c.animating ? `${c.motion}, ${c.updates} Schritte` : c.resting ? `${c.motion}, ruht (Gerät zu langsam)` : 'ruht']] : []),
      ['Zeichenfläche', `${d.canvas.join(' × ')} bei ${dec(d.pixelRatio)}-facher Dichte`], ['Kantenglättung', d.antialias === null ? null : d.antialias ? 'an' : 'aus (hohe Pixeldichte)'], ...(scene ? [['Gelände', scene.terrainActive ? `3D, ${scene.exaggeration}-fach` : scene.relief]] : [])]],
    ['Berechnet aus den Bestellungen der Karte', g ? [['Grafikspeicher bestellt: jetzt / höchstens', `${mb(g.bytes)} / ${mb(g.peak)}`], ['Texturen / Puffer / Programme', `${g.live.Texture} / ${g.live.Buffer} / ${g.live.Program}`], ['Shader übersetzt', g.compiles], ['Bildschirmkopien', g.copies], ['Kartensymbole', d.images]] : [['Grafikspeicher bestellt', null]]],
    ['Vom Browser genannt', [['Grafikeinheit', d.renderer], ['Prozessorkerne', nav.hardwareConcurrency ?? null], ['Arbeitsspeicher des Geräts (gerundet)', nav.deviceMemory ? `${nav.deviceMemory} GB` : null], ['JavaScript-Speicher', heap ? mb(heap.usedJSHeapSize) : null]]],
    ...(l || r ? [['Inhalt', [...(l ? [['Cluster / Einzelblitze', `${l.clusters} / ${l.strikes}`], ['Blitze gezählt', n ? `${n.clustered + n.individual} von ${n.delivered}` : '–']] : []), ...(r ? [['Radarkacheln geladen / fehlgeschlagen', `${r.loaded} / ${r.failed}`]] : [])]]] : []),
    ['Im Browser nie messbar', [['Prozessorlast', null], ['Auslastung der Grafikeinheit', null], ['Tatsächlich belegter Grafikspeicher', null], ['Temperatur, Drosselung', null], ['Stromverbrauch der Karte', null]]],
  ];
}

export function createDiagnosis({ root, map, scenario }) {
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const body = el('div'), run = el('button', { type: 'button', id: 'diagRun', className: 'wide', textContent: 'Messlauf starten (10 s)' }), copy = el('button', { type: 'button', id: 'diagCopy', className: 'wide', textContent: 'Bericht kopieren' }), out = el('p', { className: 'hint', role: 'status' });
  root.append(body, run, copy, out);
  let last = null;
  const show = () => body.replaceChildren(...readDiagnosis(map).flatMap(([title, rows]) => [el('h4', { textContent: title }), el('dl', {}, ...rows.flatMap(([k, v]) => { const dd = el('dd', { textContent: v === null || v === undefined ? NONE : String(v) }); if (v === null || v === undefined) dd.className = 'none'; return [el('dt', { textContent: k }), dd]; }))]));
  /** Dauerzeichnen: zeigt, was das Gerät bei Bewegung schafft. Ohne Eingriff in Stufe oder Daten. */
  async function measure(seconds = 10) {
    run.disabled = true; map.resetDiagnostics(); const end = performance.now() + seconds * 1000, before = readDiagnosis(map), first = map.getDiagnostics().frame.frames, center = map.getCamera();
    await new Promise((done) => { const step = () => { if (performance.now() >= end || document.hidden) return done(); map.map?.triggerRepaint(); requestAnimationFrame(step); }; step(); });
    const f = map.getDiagnostics().frame, fps = f.fps ?? (f.frames - first) / seconds; last = { sekunden: seconds, bilder: f.frames - first, bilderJeSekunde: Math.round(fps * 10) / 10, bildabstandMs: [f.intervalMs, f.intervalMsP95], rechenzeitMs: [f.frameMs, f.frameMsP95], stufeVorher: before.find(([t]) => t === 'Gewählt')[1].find(([k]) => k === 'Wolkenstufe')?.[1] ?? null, neigung: Math.round(center.pitch) };
    out.textContent = `Messlauf: ${dec(fps)} Bilder/s${f.fps ? `, Bildabstand ${dec(f.intervalMs)} ms, langsamste 5 % ${dec(f.intervalMsP95)} ms` : ''}.`; run.disabled = false; show(); return last;
  }
  /** Ohne Standort, Kennungen oder Wetterdaten; Kartenmitte ist nicht enthalten. */
  const report = () => ({ pme: PME_VERSION, szenario: scenario(), browser: nav.userAgent, fenster: [innerWidth, innerHeight, devicePixelRatio], werte: Object.fromEntries(readDiagnosis(map).map(([t, rows]) => [t, Object.fromEntries(rows.map(([k, v]) => [k, v ?? NONE]))])), messlauf: last ?? 'nicht durchgeführt', hinweis: 'Simulation im Labor, keine Geräteabnahme' });
  run.onclick = () => measure();
  copy.onclick = async () => { const text = JSON.stringify(report(), null, 1); try { await nav.clipboard.writeText(text); out.textContent = 'Bericht kopiert. Er enthält Browser- und Grafikangaben, aber keinen Standort.'; } catch { const area = el('textarea', { value: text, readOnly: true, rows: 8 }); out.replaceChildren('Kopieren nicht erlaubt, bitte markieren:', area); area.select(); } };
  return { show, measure, report };
}
