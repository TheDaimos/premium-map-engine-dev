// Zugang ohne Home Assistant: für das Laboratory, öffentliche Seiten und Prüfungen.
// Beantwortet dieselben Consumer-Befehle aus einer Datei platform.json und kann Störungen nachstellen. Verwaltet nichts dauerhaft.
import { buildProfile, checkRequest, evaluate } from './evaluate.js';

const fail = (code, message = code) => Object.assign(new Error(message), { code });

/** platform: Inhalt von pme/platform.json, base: Adresse dieses Ordners. */
export async function createLocalHost(platform, base, { onChange = () => {} } = {}) {
  const suites = new Map(platform.suites.map((s) => [s.id, s])), profiles = new Map(), sessions = new Map(), assignments = new Map();
  for (const draft of platform.profiles) profiles.set(draft.id, await buildProfile(draft, suites.get(draft.suite), { created: suites.get(draft.suite).created }));
  /** Nachgestellte Störungen; leer = alles in Ordnung. */
  const faults = { notInstalled: false, unavailable: false, slow: 0, missing: [], damaged: [], api: null, profileDamaged: false, mixed: false, assetsGone: false, workerGone: false };
  const answer = async (request) => {
    const chosen = assignments.get(request.consumer.id) ?? request.profile ?? platform.consumers[request.consumer.id]?.default ?? null; let profile = profiles.get(chosen) ?? null; const suite = profile ? suites.get(profile.suite) : null;
    if (profile && faults.profileDamaged) profile = { ...profile, title: `${profile.title} verändert` };
    if (profile && faults.mixed) profile = await buildProfile({ ...platform.profiles.find((p) => p.id === chosen) }, { ...suite, modules: suite.modules.map((m) => (m.id === 'lightning' ? { ...m, version: '0.11.0-dev', digest: 'f'.repeat(64) } : m)) });
    const has = (id) => suite?.modules.find((m) => m.id === id), key = (id) => `${id}@${has(id).version}`;
    const out = await evaluate({ ...request, profile: chosen, api: faults.api ?? request.api }, profile, suite, { features: platform.features, codes: platform.codes, missing: faults.missing.filter(has).map(key), damaged: faults.damaged.filter(has).map(key) });
    const { session } = request.instance; sessions.set(session, { session, consumer: request.consumer.id, version: request.consumer.version, answer: out, report: null, at: Date.now(), state: 'active' }); onChange();
    const root = new URL(`t/${suite?.tree}/`, base).href;
    return { ...out, session, heartbeat: 30, timeout: 90, integration: 'ohne Home Assistant', measure: null, delivery: out.status === 'fallback' ? null : { root: faults.assetsGone ? new URL('t/fehlt/', base).href : root, ...Object.fromEntries(['entry', 'library', 'styles', 'geoBase'].map((k) => [k, suite[k]])), worker: faults.workerGone ? 'vendor/maplibre/fehlt.mjs' : suite.worker, terrain: platform.terrain ? new URL(platform.terrain, base).href : null } };
  };
  return {
    faults, profiles, suites, sessions, assignments,
    async call(type, payload) {
      if (faults.slow) await new Promise((ok) => setTimeout(ok, faults.slow));
      if (faults.notInstalled) throw fail('unknown_command', 'Unknown command.');
      if (faults.unavailable) throw fail('pme.unavailable');
      if (type === 'consumer/handshake') return answer(checkRequest(payload.request));
      const s = sessions.get(payload.session); if (!s || s.state === 'closed') throw fail('pme.request_invalid', 'session_unknown');
      s.at = Date.now();
      if (type === 'consumer/report') s.report = payload.report; else if (type === 'consumer/goodbye') s.state = 'closed'; else if (type === 'consumer/measurement') return { id: payload.measurement.id, events: payload.measurement.events.length }; else if (type !== 'consumer/heartbeat') throw fail('unknown_command');
      onChange(); return type === 'consumer/heartbeat' ? { current: null, updateAvailable: false } : { ok: true };
    },
  };
}
