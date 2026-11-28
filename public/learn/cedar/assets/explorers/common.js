// Shared helpers for the explorers: DOM building, styles, data loading and the Caretaker entity model.
import { CEDAR_VERSION, KIND_TEXT } from './cedar-loader.js';

export const NS = 'Caretaker';

// h('div', { class: 'x', onclick: fn }, 'text', child, [more])
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false || k === 'value') continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  if (attrs && attrs.value !== undefined && attrs.value !== null) el.value = attrs.value;
  return el;
}
// Replaces el's children, skipping null/false (replaceChildren would print "null").
export function fill(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}
function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === undefined || c === null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

let uidCounter = 0;
export const uid = (prefix = 'xp') => `${prefix}-${++uidCounter}`;

export function injectCss(assets) {
  const href = new URL('explorers/explorers.css', assets).href;
  if (!document.querySelector(`link[data-xp-css]`)) {
    document.head.append(h('link', { rel: 'stylesheet', href, 'data-xp-css': '' }));
  }
}

export function badge(real) {
  return real
    ? h('span', { class: 'xp-badge real' }, `Real Cedar engine ${CEDAR_VERSION}`)
    : h('span', { class: 'xp-badge sim' }, 'Illustrative simulation (not the Cedar engine)');
}

// Clears el and returns the explorer root with a header (badge + intro).
export function frame(el, { real, intro }) {
  el.innerHTML = '';
  const root = h('div', { class: 'xp' }, h('div', { class: 'xp-head' }, badge(real), intro ? h('p', { class: 'xp-intro' }, intro) : null));
  el.append(root);
  return root;
}

const jsonCache = new Map();
export function loadJson(assets, name) {
  const url = new URL(`explorers/data/${name}`, assets).href;
  if (!jsonCache.has(url)) {
    jsonCache.set(url, fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
      return r.json();
    }).catch((e) => { jsonCache.delete(url); throw e; }));
  }
  return jsonCache.get(url);
}

export const pretty = (v) => JSON.stringify(v, null, 2);
export const clone = (v) => JSON.parse(JSON.stringify(v));

export function notice(kind, ...children) {
  return h('div', { class: `xp-note ${kind}`, role: kind === 'error' ? 'alert' : null }, ...children);
}

export function engineError(err) {
  return notice('error', h('strong', {}, 'The Cedar engine could not load. '),
    `No decision is shown, because this explorer only shows decisions from the real engine. (${err && err.message ? err.message : err})`);
}

// Renders a classified Cedar answer (see classify in cedar-loader.js).
export function renderVerdict(c) {
  const t = KIND_TEXT[c.kind];
  const cls = c.kind === 'allow' ? 'allow' : c.kind === 'failure' ? 'failure' : 'deny';
  const parts = [h('p', { class: `xp-verdict ${cls}` }, h('strong', {}, t.title)), h('p', { class: 'xp-small' }, t.text)];
  if (c.reason && c.reason.length) {
    parts.push(h('p', { class: 'xp-small' }, 'Determining policies: ', c.reason.map((r) => h('span', { class: `xp-pill ${r.effect === 'forbid' ? 'danger' : 'ok'}` }, `${r.id} (${r.effect})`))));
  }
  if (c.errors && c.errors.length) {
    const title = c.kind === 'failure' ? 'Failure errors' : 'Evaluation errors (policy skipped)';
    parts.push(h('p', { class: 'xp-small' }, h('strong', {}, title)),
      h('ul', { class: 'xp-errors' }, c.errors.map((e) => h('li', {}, e.policyId ? h('code', {}, e.policyId) : null, e.policyId ? ': ' : '', (e.error ? e.error.message : e.message) || '', e.help || (e.error && e.error.help) ? h('div', { class: 'xp-muted' }, 'Help: ', e.help || e.error.help) : null))));
  }
  return parts;
}

// ---------------------------------------------------------------- Caretaker model
export const T = (type) => `${NS}::${type}`;
export const euid = (type, id) => ({ type: T(type), id: String(id) });

// Reads an entity reference in either Cedar JSON form ({__entity:{type,id}} or {type,id}).
export function refOf(v) {
  if (v && typeof v === 'object') {
    if (v.__entity) return v.__entity;
    if (typeof v.type === 'string' && 'id' in v) return v;
  }
  return null;
}
export const sameUid = (a, b) => a && b && a.type === b.type && String(a.id) === String(b.id);
export function findEntity(data, type, id) {
  return data.entities.find((e) => sameUid(e.uid, { type: T(type), id: String(id) })) || null;
}

// Uses the same reference style that the exported entities use.
export function refStyle(data) {
  for (const e of data.entities) {
    for (const v of Object.values(e.attrs || {})) {
      const x = Array.isArray(v) ? v[0] : v;
      if (x && typeof x === 'object') return x.__entity ? 'escaped' : 'plain';
    }
  }
  return 'escaped';
}
export function mkRef(style, type, id) {
  const r = { type: T(type), id: String(id) };
  return style === 'plain' ? r : { __entity: r };
}

export const ROLE_ATTR = { viewer: 'viewerBuildings', reporter: 'reporterBuildings', inspector: 'inspectorBuildings', building_admin: 'adminBuildings' };

// Builds a User entity from memberships and assignments the same way the app's mapper does:
// X-Buildings from active assignments with role X, memberOrganisations from memberships,
// adminOrganisations from org_admin memberships. Other attributes come from the exported entity.
export function buildUserEntity(data, userId, memberships, assignments) {
  const style = refStyle(data);
  const base = findEntity(data, 'User', userId);
  const user = data.users.find((u) => String(u.id) === String(userId));
  const ids = (list) => [...new Set(list.map(Number))].sort((a, b) => a - b);
  const active = assignments.filter((a) => !a.revoked);
  const attrs = { ...(base ? clone(base.attrs) : { email: user ? user.email : '' }) };
  attrs.memberOrganisations = ids(memberships.map((m) => m.organisation_id)).map((id) => mkRef(style, 'Organisation', id));
  attrs.adminOrganisations = ids(memberships.filter((m) => m.role === 'org_admin').map((m) => m.organisation_id)).map((id) => mkRef(style, 'Organisation', id));
  for (const [role, attr] of Object.entries(ROLE_ATTR)) {
    attrs[attr] = ids(active.filter((a) => a.role === role).map((a) => a.building_id)).map((id) => mkRef(style, 'Building', id));
  }
  return { uid: euid('User', userId), attrs, parents: base ? clone(base.parents || []) : [] };
}

export function withEntity(entities, entity) {
  return [...entities.filter((e) => !sameUid(e.uid, entity.uid)), entity];
}

export const action = (id) => ({ type: `${NS}::Action`, id });

export function contextFor(data, actionId) {
  return (data.contexts && data.contexts[actionId]) ? clone(data.contexts[actionId]) : {};
}

export const buildingName = (data, id) => (data.buildings.find((s) => String(s.id) === String(id)) || {}).name || `Building ${id}`;
export const orgName = (data, id) => (data.organisations.find((o) => String(o.id) === String(id)) || {}).name || `Organisation ${id}`;
