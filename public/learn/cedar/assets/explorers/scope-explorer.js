// Scope explorer: every action on every seeded resource for one user, decided live by the real engine.
// Toggling a membership or assignment rebuilds the user's entity the way the app's mapper does.
import { h, fill, uid, frame, injectCss, loadJson, pretty, notice, engineError, euid, action, contextFor, buildUserEntity, withEntity, buildingName, orgName } from './common.js';
import { loadCedar, classify } from './cedar-loader.js';

const BUILDING_ROLES = ['viewer', 'reporter', 'inspector', 'building_admin'];
const ORG_ROLES = ['member', 'org_admin'];

export async function mount(el, { assets }) {
  injectCss(assets);
  const root = frame(el, { real: true, intro: 'Pick a user. Each chip is one Cedar decision for one action on one resource, computed live in your browser. Revoke or grant a role and every decision is evaluated again.' });
  let data, cedar;
  try { data = await loadJson(assets, 'authz-data.json'); } catch (e) { root.append(notice('error', `The authorization data could not load (${e.message}).`)); return; }
  try { cedar = await loadCedar(assets); } catch (e) { root.append(engineError(e)); return; }

  const id = uid('scope');
  let user, memberships, assignments;

  const userSel = h('select', { id: `${id}-user`, onchange: () => selectUser(userSel.value) },
    data.users.map((u) => h('option', { value: String(u.id) }, `${u.name} (user ${u.id}, ${u.email})`)));
  const togglesBox = h('div');
  const summary = h('p', { class: 'xp-small', 'aria-live': 'polite' });
  const detail = h('div', { class: 'xp-pane soft xp-detail sticky', 'aria-live': 'polite' }, 'Hover over or focus a chip to see which policies decided it.');
  const grid = h('div');
  const entityPre = h('pre', { class: 'xp-json', tabindex: '0', 'aria-label': 'User entity as Cedar receives it' });

  root.append(
    h('div', { class: 'xp-row', style: 'margin-bottom:10px' }, h('label', { for: userSel.id }, 'User'), userSel),
    h('div', { class: 'xp-side' },
      h('div', { class: 'xp-stack' },
        h('div', { class: 'xp-pane' }, togglesBox),
        h('div', { class: 'xp-pane' }, h('h3', {}, 'User entity as Cedar receives it'),
          h('p', { class: 'xp-muted' }, 'Rebuilt from the checked rows: one set of buildings per role, plus the organisations.'), entityPre)),
      h('div', { class: 'xp-stack' }, summary, detail, grid)),
    h('ul', { class: 'xp-legend' },
      h('li', {}, h('span', { class: 'xp-chip allow' }, '✓ allow')),
      h('li', {}, h('span', { class: 'xp-chip deny' }, '✗ deny (no permit)')),
      h('li', {}, h('span', { class: 'xp-chip forbid' }, '⊘ deny (forbid)')),
      h('li', {}, h('span', { class: 'xp-chip error' }, '! error')),
      h('li', {}, 'ManageBuildingRoles uses the context ', h('code', {}, JSON.stringify(contextFor(data, 'ManageBuildingRoles'))))));

  function selectUser(userId) {
    user = data.users.find((u) => String(u.id) === String(userId));
    memberships = user.memberships.map((m) => ({ ...m, on: true }));
    assignments = user.assignments.map((a) => ({ ...a, on: !a.revoked, origRevoked: !!a.revoked }));
    renderToggles();
    evaluate();
  }

  function renderToggles() {
    const mBox = h('fieldset', { class: 'xp-toggles' }, h('legend', {}, 'Organisation roles (memberships rows)'));
    memberships.forEach((m) => mBox.append(h('label', { class: 'xp-check' },
      h('input', { type: 'checkbox', checked: m.on, onchange: (e) => { m.on = e.target.checked; evaluate(); } }),
      h('span', {}, `${m.role} of ${orgName(data, m.organisation_id)} (${m.organisation_id})`, m.added ? h('span', { class: 'xp-muted' }, ' · added here') : null))));
    if (!memberships.length) mBox.append(h('p', { class: 'xp-muted' }, 'No memberships.'));
    const aBox = h('fieldset', { class: 'xp-toggles' }, h('legend', {}, 'Building roles (building_role_assignments rows)'));
    assignments.forEach((a) => aBox.append(h('label', { class: 'xp-check' },
      h('input', { type: 'checkbox', checked: a.on, onchange: (e) => { a.on = e.target.checked; evaluate(); } }),
      h('span', {}, `${a.role} at ${buildingName(data, a.building_id)} (${a.building_id})`,
        a.origRevoked ? h('span', { class: 'xp-muted' }, ' · revoked in the database (revoked_at is set), so the mapper leaves it out. Check it to grant it again.') : null,
        a.added ? h('span', { class: 'xp-muted' }, ' · added here') : null))));
    if (!assignments.length) aBox.append(h('p', { class: 'xp-muted' }, 'No building role assignments.'));

    const gBuilding = h('select', { 'aria-label': 'Building for the new role' }, data.buildings.map((s) => h('option', { value: String(s.id) }, `${s.name} (${s.id})`)));
    const gRole = h('select', { 'aria-label': 'Role to grant' }, BUILDING_ROLES.map((r) => h('option', { value: r }, r)));
    const gOrg = h('select', { 'aria-label': 'Organisation for the membership' }, data.organisations.map((o) => h('option', { value: String(o.id) }, `${o.name} (${o.id})`)));
    const gOrgRole = h('select', { 'aria-label': 'Organisation role' }, ORG_ROLES.map((r) => h('option', { value: r }, r)));
    fill(togglesBox, 
      h('h3', {}, `Roles of ${user.name}`), mBox, aBox,
      h('div', { class: 'xp-row', style: 'margin-bottom:8px' }, gRole, h('span', { class: 'xp-small' }, 'at'), gBuilding,
        h('button', { type: 'button', class: 'xp-btn small', onclick: () => {
          const ex = assignments.find((a) => String(a.building_id) === gBuilding.value && a.role === gRole.value);
          if (ex) ex.on = true; else assignments.push({ building_id: Number(gBuilding.value), role: gRole.value, revoked: false, on: true, added: true });
          renderToggles(); evaluate();
        } }, 'Grant building role')),
      h('div', { class: 'xp-row', style: 'margin-bottom:8px' }, gOrgRole, h('span', { class: 'xp-small' }, 'of'), gOrg,
        h('button', { type: 'button', class: 'xp-btn small', onclick: () => {
          // memberships have one row per user and organisation: a new role replaces the old one.
          const ex = memberships.find((m) => String(m.organisation_id) === gOrg.value);
          if (ex) { ex.role = gOrgRole.value; ex.on = true; } else memberships.push({ organisation_id: Number(gOrg.value), role: gOrgRole.value, on: true, added: true });
          renderToggles(); evaluate();
        } }, 'Set membership')),
      h('button', { type: 'button', class: 'xp-btn small', onclick: () => selectUser(user.id) }, 'Reset to the database rows'));
  }

  function decide(entities, actionId, type, rid) {
    const call = {
      principal: euid('User', user.id), action: action(actionId), resource: euid(type, rid), context: contextFor(data, actionId),
      schema: data.schema, validateRequest: true, policies: { staticPolicies: data.policies }, entities,
    };
    let answer;
    try { answer = cedar.isAuthorized(call); } catch (e) { answer = { type: 'failure', errors: [{ message: String(e.message || e) }] }; }
    return classify(answer, data.policies);
  }

  function chip(entities, actionId, type, rid, label, tally) {
    const c = decide(entities, actionId, type, rid);
    tally.total++;
    if (c.kind === 'allow') tally.allow++;
    const cls = { allow: 'allow', deny: 'deny', 'deny-forbid': 'forbid', 'deny-errors': 'error', failure: 'error' }[c.kind];
    const mark = { allow: '✓', deny: '✗', forbid: '⊘', error: '!' }[cls];
    let why;
    if (c.kind === 'failure') why = `failure: ${c.errors.map((e) => e.message).join('; ')}`;
    else if (c.reason.length) why = `${c.decision} by ${c.reason.map((r) => `${r.id} (${r.effect})`).join(', ')}`;
    else why = c.errors.length ? `deny; skipped by errors: ${c.errors.map((e) => e.policyId).join(', ')}` : 'deny: no permit matched';
    const text = `${actionId} on ${label}: ${why}`;
    const show = () => { detail.textContent = text; };
    return h('button', { type: 'button', class: `xp-chip ${cls}`, title: text, 'aria-label': `${actionId}: ${c.decision || 'failure'}. ${why}`, onmouseenter: show, onfocus: show, onclick: show }, `${mark} ${actionId}`);
  }

  function row(entities, type, rid, label, tally) {
    return h('div', { class: 'xp-res' }, h('div', { class: 'xp-res-name' }, label),
      h('div', { class: 'xp-chips' }, (data.actions[type] || []).map((a) => chip(entities, a, type, rid, label, tally))));
  }

  function evaluate() {
    const entity = buildUserEntity(data, user.id, memberships.filter((m) => m.on), assignments.filter((a) => a.on).map((a) => ({ ...a, revoked: false })));
    entityPre.textContent = pretty(entity);
    const entities = withEntity(data.entities, entity);
    const tally = { allow: 0, total: 0 };
    fill(grid, ...data.organisations.map((o) => {
      const buildings = data.buildings.filter((s) => String(s.organisation_id) === String(o.id));
      return h('section', { class: 'xp-org', 'aria-label': o.name },
        h('h3', {}, `${o.name} (organisation ${o.id})`),
        row(entities, 'Organisation', o.id, `Organisation ${o.id}`, tally),
        buildings.map((s) => h('div', { class: 'xp-building' },
          h('h4', {}, `${s.name} (building ${s.id})`),
          row(entities, 'Building', s.id, `Building ${s.id}`, tally),
          data.issues.filter((e) => String(e.building_id) === String(s.id)).map((e) => row(entities, 'Issue', e.id, `Issue ${e.id} · ${e.title} (${e.status})`, tally)),
          data.inspections.filter((a) => String(a.building_id) === String(s.id)).map((a) => row(entities, 'Inspection', a.id, `Inspection ${a.id} · ${a.title} (${a.status})`, tally)))));
    }));
    const viewable = data.issues.filter((e) => decide(entities, 'ViewIssue', 'Issue', e.id).kind === 'allow').map((e) => e.id);
    summary.textContent = `${user.name}: ${tally.allow} of ${tally.total} checks allowed. Issues this user can view: ${viewable.length ? viewable.join(', ') : 'none'}.`;
  }

  selectUser(data.users[0].id);
}
