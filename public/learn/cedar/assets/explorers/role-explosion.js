// Role explosion: a counting model (not the Cedar engine) that compares how three designs grow.
import { h, fill, uid, frame, injectCss, loadJson } from './common.js';

const INPUTS = [
  { key: 'orgs', label: 'Organisations', min: 1, max: 50, step: 1, value: 2 },
  { key: 'buildings', label: 'Buildings (all organisations)', min: 1, max: 500, step: 1, value: 4 },
  { key: 'roles', label: 'Roles per building', min: 1, max: 8, step: 1, value: 4 },
  { key: 'users', label: 'Users', min: 1, max: 20000, step: 1, value: 6 },
  { key: 'held', label: 'Average building roles held per user', min: 0, max: 50, step: 0.1, value: 1.2 },
];
const fmt = (n) => (n === null ? '?' : Math.round(n).toLocaleString('en-IE'));

export async function mount(el, { assets }) {
  injectCss(assets);
  const root = frame(el, { real: false, intro: 'A counting model. Change the numbers and compare how many things each design needs. No authorization decision is made here.' });
  let policyCount = null;
  let policyNote = '';
  try {
    const data = await loadJson(assets, 'authz-data.json');
    policyCount = Object.keys(data.policies).length;
    policyNote = `the ${policyCount} policies in the final application`;
  } catch (e) {
    policyNote = `the policy count could not load (${e.message})`;
  }

  const id = uid('re');
  const state = Object.fromEntries(INPUTS.map((i) => [i.key, i.value]));
  let log = false;
  const controls = h('div', { class: 'xp-pane' }, h('h3', {}, 'Inputs'));
  for (const inp of INPUTS) {
    const range = h('input', { type: 'range', id: `${id}-${inp.key}`, min: inp.min, max: Math.min(inp.max, inp.key === 'users' ? 2000 : inp.max), step: inp.step, value: String(inp.value) });
    const num = h('input', { type: 'number', min: inp.min, max: inp.max, step: inp.step, value: String(inp.value), 'aria-label': `${inp.label} (number)` });
    const set = (v, from) => {
      let n = Number(v);
      if (!Number.isFinite(n)) return;
      n = Math.max(inp.min, Math.min(inp.max, n));
      state[inp.key] = n;
      if (from !== range) range.value = String(n);
      if (from !== num) num.value = String(n);
      update();
    };
    range.addEventListener('input', () => set(range.value, range));
    num.addEventListener('change', () => set(num.value === '' ? inp.min : num.value, null));
    num.addEventListener('input', () => { if (num.value !== '') set(num.value, num); });
    controls.append(h('div', { class: 'xp-field' }, h('label', { for: range.id }, inp.label), h('div', { class: 'xp-range' }, range, num)));
  }
  const logBtn = h('button', { type: 'button', class: 'xp-btn small', 'aria-pressed': 'false', onclick: () => { log = !log; logBtn.setAttribute('aria-pressed', String(log)); logBtn.textContent = log ? 'Scale: logarithmic' : 'Scale: linear'; update(); } }, 'Scale: linear');
  const cards = h('div', { class: 'xp-counts', 'aria-live': 'polite' });
  const bars = h('div', { class: 'xp-bars', role: 'img' });
  root.append(h('div', { class: 'xp-side' }, controls,
    h('div', { class: 'xp-stack' }, cards,
      h('div', { class: 'xp-pane' }, h('div', { class: 'xp-row spread' }, h('h3', { style: 'margin:0' }, 'Counts compared'), logBtn), bars),
      h('p', { class: 'xp-muted' }, 'Counting model: the numbers are arithmetic on your inputs, not measurements of a running system.'))));

  function update() {
    const { orgs, buildings, roles, users, held } = state;
    const items = [
      { key: 'static', title: 'Static roles ("one role per building")', value: buildings * roles, cls: '',
        text: `Each building needs its own copy of each role, such as "Dublin Offices viewer": ${fmt(buildings)} buildings × ${fmt(roles)} roles. Every new building adds ${fmt(roles)} roles. Static organisation roles (member and org_admin for each of ${fmt(orgs)} organisations) would add ${fmt(orgs * 2)} more.` },
      { key: 'rows', title: 'Assignment rows (per-building table)', value: users * held, cls: '',
        text: `One building_role_assignments row for each role a user holds at a building: ${fmt(users)} users × ${held} roles on average. Rows are data, not code; this is the design the course uses.` },
      { key: 'policies', title: 'Cedar policies (attribute-based)', value: policyCount, cls: 'constant',
        text: `Constant: ${policyNote}. Policies test "resource in principal.adminBuildings", so more buildings or users add data, not policies.` },
      { key: 'links', title: 'Template-linked policies (one link per assignment)', value: users * held, cls: 'link',
        text: 'If every assignment became a template link, the policy store would hold one linked policy for each assignment row.' },
    ];
    fill(cards, ...items.map((it) => h('div', { class: 'xp-count-card' }, h('div', { class: 'xp-small' }, h('strong', {}, it.title)), h('div', { class: 'num' }, fmt(it.value)), h('p', { class: 'xp-muted', style: 'margin:4px 0 0' }, it.text))));
    const vals = items.map((it) => it.value || 0);
    const max = Math.max(1, ...vals);
    const scale = (v) => (log ? (v <= 0 ? 0 : Math.log10(v + 1) / Math.log10(max + 1)) : v / max) * 100;
    bars.setAttribute('aria-label', `Bar chart, ${log ? 'logarithmic' : 'linear'} scale: ${items.map((it) => `${it.title} ${fmt(it.value)}`).join('; ')}`);
    fill(bars, ...items.map((it) => h('div', { class: 'xp-bar', 'aria-hidden': 'true' },
      h('span', {}, it.title), h('div', { class: 'xp-bar-track' }, h('div', { class: `xp-bar-fill ${it.cls}`, style: `width:${scale(it.value || 0).toFixed(2)}%` })), h('span', { class: 'xp-bar-val' }, fmt(it.value)))));
  }
  update();
}
