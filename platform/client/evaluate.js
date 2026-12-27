// Verträge der PME-Plattform im Browser: dieselben Regeln wie custom_components/premium_map_engine/contract.py.
// tests/platform/vectors.json hält beide Seiten gleich. Keine Abhängigkeit von Home Assistant.

export const API_VERSIONS = [1];
export const REQUEST_SCHEMA = 'pme.handshake.request.v1', HANDSHAKE_SCHEMA = 'pme.handshake.v1', PROFILE_SCHEMA = 'pme.profile.v1';
const PROFILE_FIELDS = ['id', 'family', 'channel', 'title', 'suite', 'tree', 'modules', 'features', 'rendering', 'views', 'budgets', 'consumers', 'dataContracts', 'resources', 'api'];
const IDENT = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/, VERSION = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-.]?([0-9A-Za-z][0-9A-Za-z.-]*))?(?:\+.*)?$/;

export class ContractError extends Error { constructor(code, detail = '') { super(detail ? `${code}: ${detail}` : code); this.code = code; this.detail = detail; } }
const need = (ok, detail) => { if (!ok) throw new ContractError('pme.request_invalid', detail); };

/** Eindeutige JSON-Form: sortierte Schlüssel, keine Leerzeichen. */
export const canonical = (v) => (Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : JSON.stringify(v));
export async function digest(value) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(typeof value === 'string' ? value : canonical(value)))); }
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
const byteOrder = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const treeDigest = async (pins) => (await digest(pins.map((p) => `${p.id}@${p.version}:${p.digest}`).sort(byteOrder).join('\n'))).slice(0, 24);
export const profileDigest = (p) => digest(Object.fromEntries(PROFILE_FIELDS.map((k) => [k, p[k]])));

function parse(text) {
  const m = VERSION.exec(String(text).trim()); if (!m) throw new ContractError('pme.request_invalid', `Version ${text}`);
  return { core: [m[1], m[2] ?? 0, m[3] ?? 0].map(Number), pre: m[4] ? m[4].split(/[.-]/).filter(Boolean).map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : null };
}
/** SemVer-Reihenfolge: -1, 0 oder 1. Vorabversionen liegen vor der Freigabe. */
export function compareVersions(a, b) {
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] < y.core[i] ? -1 : 1;
  if (!x.pre || !y.pre) return x.pre ? -1 : y.pre ? 1 : 0;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i], q = y.pre[i]; if (p === q) continue;
    if (p === undefined || q === undefined) return p === undefined ? -1 : 1;
    if (typeof p !== typeof q) return typeof p === 'number' ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}
export function inRange(version, expression) {
  for (const token of expression.split(/\s+/).filter((t) => t && t !== '*')) {
    const [, op = '=', other] = /^(>=|<=|>|<|=)?(.+)$/.exec(token), c = compareVersions(version, other);
    if (op === '<' && !parse(other).pre && parse(version).core.join() === parse(other).core.join()) return false; // <0.11.0 schließt 0.11.0-dev aus
    if (!{ '>=': c >= 0, '<=': c <= 0, '>': c > 0, '<': c < 0, '=': c === 0 }[op]) return false;
  }
  return true;
}

/** Verträglichkeit einer Revision mit ihrem geprüften Verbund. Leere Liste = in Ordnung. */
export async function checkProfile(profile, suite) {
  const out = [], add = (code, detail) => out.push({ code, detail });
  if (profile.schema !== PROFILE_SCHEMA || (await profileDigest(profile)) !== profile.digest) { add('profile.damaged', `${profile.id} r${profile.revision}`); return out; }
  if (!suite) { add('module.missing', `Verbund ${profile.suite}`); return out; }
  const pin = (m) => `${m.id}@${m.version}:${m.digest}`, a = new Set(profile.modules.map(pin)), b = new Set(suite.modules.map(pin));
  const differ = [...profile.modules, ...suite.modules].filter((m) => !a.has(pin(m)) || !b.has(pin(m)));
  if (differ.length || (await treeDigest(profile.modules)) !== profile.tree) { add('profile.combination_unverified', [...new Set(differ.map((m) => `${m.id}@${m.version}`))].sort(byteOrder).join(', ') || profile.tree); return out; }
  const have = new Map(profile.modules.map((m) => [m.id, m])), rules = new Map(suite.modules.map((m) => [m.id, m])), owner = new Map(suite.modules.flatMap((m) => (m.provides ?? []).map((f) => [f, m.id])));
  for (const m of profile.modules) for (const [other, expression] of Object.entries(rules.get(m.id).requires ?? {})) {
    if (m.enabled && !have.get(other)?.enabled) add('module.dependency_missing', `${m.id} braucht ${other}`);
    else if (have.has(other) && !inRange(have.get(other).version, expression)) add(other === 'render-core' ? 'core.incompatible' : 'module.dependency_missing', `${m.id} braucht ${other} ${expression}`);
  }
  for (const id of ['render-core', 'maplibre']) if (!have.get(id)?.enabled) add('module.dependency_missing', `${id} ist unverzichtbar`);
  for (const f of profile.features) { const id = owner.get(f); if (!id) add('module.missing', `Funktion ${f}`); else if (!have.get(id).enabled) add('module.dependency_missing', `${f} braucht ${id}`); }
  return out;
}

export function checkRequest(r) {
  need(r && typeof r === 'object' && r.schema === REQUEST_SCHEMA, 'Schema');
  need(r.consumer && r.instance, 'consumer und instance');
  for (const v of [r.consumer.id, r.instance.id, r.instance.session]) need(typeof v === 'string' && IDENT.test(v), 'Kennung');
  parse(r.consumer.version ?? '');
  for (const k of ['required', 'optional']) need(!r[k] || (Array.isArray(r[k]) && r[k].length <= 64 && r[k].every((f) => typeof f === 'string' && IDENT.test(f))), 'Funktionsliste');
  need(Array.isArray(r.api) && r.api.length && r.api.every(Number.isInteger), 'api');
  return { ...r, profile: r.profile ?? null, required: r.required ?? [], optional: r.optional ?? [], dataContracts: r.dataContracts ?? {} };
}

/** Antwort auf einen Handshake, ohne Sitzung und Adressen. */
export async function evaluate(request, profile, suite, { features, codes, missing = [], damaged = [] }) {
  const reasons = [], add = (code, detail = '') => reasons.push({ code, detail }), { consumer } = request;
  const needed = [...new Set(request.required)], wished = [...new Set(request.optional)].filter((f) => !needed.includes(f));
  const api = API_VERSIONS.filter((v) => request.api.includes(v)).sort((a, b) => a - b), list = (v) => `[${v.join(', ')}]`;
  let granted = [], absent = [];
  if (!api.length) add('pme.api_incompatible', `PME ${list(API_VERSIONS)}, Anwendung ${list(request.api)}`);
  if (!profile) { add('profile.unknown', request.profile ?? ''); absent = [...needed, ...wished]; } else {
    const expression = profile.consumers[consumer.id];
    if (expression === undefined) add('profile.incompatible', `${profile.id} kennt ${consumer.id} nicht`);
    else if (!inRange(consumer.version, expression)) add('consumer.version_incompatible', `${consumer.version} passt nicht zu ${expression}`);
    for (const [name, versions] of Object.entries(request.dataContracts)) if (!versions.some((v) => profile.dataContracts[name]?.includes(v))) add('contract.data_incompatible', `${name} ${list(versions)}`);
    reasons.push(...(await checkProfile(profile, suite)));
    for (const m of missing) add('module.missing', m);
    for (const m of damaged) add('module.damaged', m);
    granted = [...profile.features]; absent = [...needed, ...wished].filter((f) => !granted.includes(f));
    for (const f of absent) add(needed.includes(f) ? 'feature.required_missing' : 'feature.missing', f);
  }
  const blocked = reasons.filter((r) => codes[r.code].fallback), status = blocked.length ? 'fallback' : reasons.length ? 'degraded' : 'ready', ok = status !== 'fallback', pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
  return {
    schema: HANDSHAKE_SCHEMA, status, reasons, api: api.at(-1) ?? null,
    profile: profile ? pick(profile, ['id', 'revision', 'digest', 'status', 'channel', 'title', 'suite', 'tree']) : null,
    modules: profile ? profile.modules.map((m) => pick(m, ['id', 'version', 'digest', 'enabled'])) : [],
    features: { granted: ok ? granted : [], experimental: ok ? granted.filter((f) => features[f]?.state === 'experimental') : [], missing: absent },
    dataContracts: profile?.dataContracts ?? {}, rendering: profile?.rendering ?? {}, views: profile?.views ?? {}, budgets: profile?.budgets ?? {},
    fallback: { required: !ok, reason: blocked[0]?.code ?? null, detail: blocked[0]?.detail ?? null },
  };
}

/** Entwurf + Verbund → Profilmanifest, wie die Integration es anlegt. */
export async function buildProfile(draft, suite, { revision = 1, created = '' } = {}) {
  const off = draft.modulesOff ?? [];
  const body = { id: draft.id, family: draft.family, channel: draft.channel, title: draft.title ?? draft.id, suite: suite.id, tree: suite.tree, modules: suite.modules.map((m) => ({ id: m.id, version: m.version, digest: m.digest, enabled: !off.includes(m.id) })), features: [...new Set(draft.features ?? [])].sort(byteOrder), rendering: draft.rendering ?? {}, views: draft.views ?? {}, budgets: draft.budgets ?? {}, consumers: draft.consumers ?? {}, dataContracts: draft.dataContracts ?? {}, resources: draft.resources ?? [], api: draft.api ?? [1] };
  return { schema: PROFILE_SCHEMA, revision, ...body, status: draft.status ?? 'DEV', created, parent: null, note: '', digest: await digest(body) };
}
