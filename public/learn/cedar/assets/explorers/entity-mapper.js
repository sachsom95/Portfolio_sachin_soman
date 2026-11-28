// Entity mapper: database rows on the left, the Cedar entities built from them on the right.
// The entities are the exported ones from authz-data.json; this module only links each value to its source cell.
import { h, fill, uid, frame, injectCss, loadJson, notice, findEntity, refOf, buildingName, ROLE_ATTR } from './common.js';

const ROLE_OF_ATTR = Object.fromEntries(Object.entries(ROLE_ATTR).map(([r, a]) => [a, r]));

export async function mount(el, { assets }) {
  injectCss(assets);
  const root = frame(el, { real: true, intro: 'The entities on the right are the JSON that the app builds and passes to Cedar. Hover over or focus a value to see the database row and column it comes from.' });
  let data;
  try { data = await loadJson(assets, 'authz-data.json'); } catch (e) { root.append(notice('error', `The authorization data could not load (${e.message}).`)); return; }

  const id = uid('map');
  const userSel = h('select', { id: `${id}-u`, onchange: render }, data.users.map((u) => h('option', { value: String(u.id) }, `${u.name} (user ${u.id})`)));
  const resSel = h('select', { id: `${id}-r`, onchange: render },
    h('optgroup', { label: 'Issues' }, data.issues.map((e) => h('option', { value: `Issue:${e.id}` }, `Issue ${e.id} · ${e.title}`))),
    h('optgroup', { label: 'Inspections' }, data.inspections.map((a) => h('option', { value: `Inspection:${a.id}` }, `Inspection ${a.id} · ${a.title}`))));
  const left = h('div', { class: 'xp-pane', 'aria-label': 'Database rows' });
  const right = h('div', { class: 'xp-pane', 'aria-label': 'Cedar entities' });
  const explain = h('div', { class: 'xp-pane soft xp-detail sticky', 'aria-live': 'polite' }, 'Hover over or focus an underlined value in the entities.');

  root.append(
    h('div', { class: 'xp-row', style: 'margin-bottom:10px' },
      h('label', { for: userSel.id }, 'User'), userSel, h('label', { for: resSel.id }, 'Resource'), resSel),
    notice('trust', h('strong', {}, 'From the session: '), 'only the user id. ',
      h('strong', {}, 'From the database: '), 'every other value (email, memberships, assignments, the resource row, its building and organisation). ',
      h('strong', {}, 'From the request: '), 'only which resource id to load; the server looks the row up.'),
    explain,
    h('div', { class: 'xp-cols', style: 'margin-top:12px' }, left, right));

  // ---- highlighting
  function clear() { root.querySelectorAll('.xp-hl').forEach((n) => n.classList.remove('xp-hl')); root.querySelectorAll('.xp-src.active').forEach((n) => n.classList.remove('active')); }
  function activate(span) {
    clear();
    span.classList.add('active');
    const keys = span.dataset.src.split(' ');
    let found = 0;
    for (const k of keys) root.querySelectorAll(`[data-cell="${CSS.escape(k)}"]`).forEach((n) => { n.classList.add('xp-hl'); found++; });
    explain.textContent = span.dataset.note + (found ? '' : ' (no matching row in this view)');
  }
  function srcSpan(text, src) {
    if (!src) return text;
    return h('span', { class: `xp-src${src.session ? ' session' : ''}`, tabindex: '0', dataset: { src: src.cells.join(' '), note: src.note },
      onmouseenter: (e) => activate(e.currentTarget), onfocus: (e) => activate(e.currentTarget), onmouseleave: clear, onblur: clear }, text);
  }

  // ---- JSON with linked values
  const pad = (n) => '  '.repeat(n);
  function json(v, path, srcFor, ind = 0) {
    const leaf = v === null || typeof v !== 'object' || (path.length > 0 && refOf(v));
    if (leaf) return [srcSpan(JSON.stringify(v), srcFor(path, v))];
    const entries = Array.isArray(v) ? v.map((x, i) => [i, x]) : Object.entries(v);
    if (!entries.length) return [Array.isArray(v) ? '[]' : '{}'];
    const out = [Array.isArray(v) ? '[\n' : '{\n'];
    entries.forEach(([k, x], i) => {
      out.push(pad(ind + 1), Array.isArray(v) ? '' : `${JSON.stringify(k)}: `, ...json(x, [...path, k], srcFor, ind + 1), i < entries.length - 1 ? ',\n' : '\n');
    });
    out.push(pad(ind), Array.isArray(v) ? ']' : '}');
    return out;
  }

  // ---- tables
  function table(caption, cols, rows) {
    return h('div', { class: 'xp-tablewrap', style: 'margin-bottom:10px' },
      h('table', {}, h('caption', { class: 'xp-small', style: 'text-align:left;font-weight:650;padding:2px 0' }, caption),
        h('thead', {}, h('tr', {}, cols.map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, rows.length ? rows : h('tr', {}, h('td', { colspan: cols.length, class: 'xp-rownote' }, '(no rows)')))));
  }
  const tr = (key, cols, values, extra = {}) => h('tr', extra, cols.map((c) => h('td', { dataset: { cell: `${key}:${c}` } }, values[c] === null || values[c] === undefined ? 'NULL' : String(values[c]))));

  function render() {
    const user = data.users.find((u) => String(u.id) === userSel.value);
    const [rtype, ridRaw] = resSel.value.split(':');
    const rid = ridRaw;
    const same = (a, b) => String(a) === String(b);
    const row = (rtype === 'Issue' ? data.issues : data.inspections).find((r) => same(r.id, rid));
    const building = data.buildings.find((s) => same(s.id, row.building_id));
    const org = data.organisations.find((o) => same(o.id, building.organisation_id));
    const U = user.id;

    const aCols = ['user_id', 'building_id', 'role', 'revoked_at'];
    const aRows = user.assignments.map((a, i) => {
      const r = tr(`assign:${i}`, aCols, { user_id: U, building_id: a.building_id, role: a.role, revoked_at: a.revoked ? 'set (revoked)' : null }, { class: a.revoked ? 'revoked' : '' });
      r.append(h('td', { class: 'xp-rownote' }, a.revoked ? 'filtered out by revoked_at IS NULL' : ''));
      return r;
    });
    const resCols = rtype === 'Issue' ? ['id', 'building_id', 'title', 'status', 'priority', 'reported_by'] : ['id', 'building_id', 'title', 'status', 'created_by'];
    fill(left, 
      h('h3', {}, 'Database rows'),
      table('session (from the signed cookie)', ['sess.userId'], [h('tr', {}, h('td', { dataset: { cell: 'session:userId' } }, String(U)))]),
      table('users', ['id', 'email', 'name'], [tr(`user:${U}`, ['id', 'email', 'name'], user)]),
      table('memberships', ['user_id', 'organisation_id', 'role'], user.memberships.map((m) => tr(`member:${m.organisation_id}`, ['user_id', 'organisation_id', 'role'], { user_id: U, ...m }))),
      table('building_role_assignments', [...aCols, 'note'], aRows),
      table(rtype === 'Issue' ? 'issues' : 'inspections', resCols, [tr(`res:${rid}`, resCols, row)]),
      table('buildings', ['id', 'organisation_id', 'name'], [tr(`building:${building.id}`, ['id', 'organisation_id', 'name'], building)]),
      table('organisations', ['id', 'name'], [tr(`org:${org.id}`, ['id', 'name'], org)]));

    const userSrc = (path, v) => {
      const [a, b] = path;
      if (a === 'uid') return { cells: ['session:userId', `user:${U}:id`], session: true, note: `The principal id comes from the session (userId ${U}). The mapper loads users row ${U} with it.` };
      if (a !== 'attrs') return null;
      if (b === 'email') return { cells: [`user:${U}:email`], note: 'users.email' };
      const r = refOf(v);
      if (!r) return null;
      if (b === 'memberOrganisations') return { cells: [`member:${r.id}:organisation_id`, `member:${r.id}:role`], note: `memberships row for organisation ${r.id} (any role: member or org_admin).` };
      if (b === 'adminOrganisations') return { cells: [`member:${r.id}:organisation_id`, `member:${r.id}:role`], note: `memberships row for organisation ${r.id} with role org_admin.` };
      const role = ROLE_OF_ATTR[b];
      if (role) {
        const i = user.assignments.findIndex((x) => !x.revoked && String(x.building_id) === r.id && x.role === role);
        return { cells: [`assign:${i}:building_id`, `assign:${i}:role`, `assign:${i}:revoked_at`], note: `building_role_assignments row: role ${role} at ${buildingName(data, r.id)} (${r.id}), revoked_at IS NULL.` };
      }
      return null;
    };
    const fk = rtype === 'Issue' ? { reportedBy: 'reported_by' } : { createdBy: 'created_by' };
    const resSrc = (path) => {
      const [a, b] = path;
      if (a === 'uid') return { cells: [`res:${rid}:id`], note: `The id comes from the URL, as untrusted text. The route parses it and loads the row; the entity is built from the row.` };
      if (a === 'parents') return { cells: [`res:${rid}:building_id`], note: `Parent: the ${rtype.toLowerCase()} is "in" its building, from ${rtype === 'Issue' ? 'issues' : 'inspections'}.building_id.` };
      if (a !== 'attrs') return null;
      if (b === 'building') return { cells: [`res:${rid}:building_id`], note: 'building_id column' };
      if (fk[b]) return { cells: [`res:${rid}:${fk[b]}`], note: `${fk[b]} column (a users.id)` };
      if (resCols.includes(b)) return { cells: [`res:${rid}:${b}`], note: `${b} column` };
      return null;
    };
    const buildingSrc = (path) => {
      const [a, b] = path;
      if (a === 'uid') return { cells: [`building:${building.id}:id`], note: 'buildings.id' };
      if (a === 'parents' || b === 'organisation') return { cells: [`building:${building.id}:organisation_id`], note: 'buildings.organisation_id: the building is "in" its organisation, so org_admin reaches it.' };
      if (b === 'name') return { cells: [`building:${building.id}:name`], note: 'buildings.name' };
      return null;
    };
    const orgSrc = (path) => {
      const [a, b] = path;
      if (a === 'uid') return { cells: [`org:${org.id}:id`], note: 'organisations.id' };
      if (b === 'name') return { cells: [`org:${org.id}:name`], note: 'organisations.name' };
      return null;
    };
    const block = (title, entity, srcFor) => h('div', { class: 'xp-entity' }, h('h4', {}, title),
      entity ? h('pre', { class: 'xp-json' }, ...json(entity, [], srcFor)) : notice('warn', 'This entity is not in the exported data.'));
    fill(right, 
      h('h3', {}, 'Cedar entities'),
      block(`Principal: User ${U}`, findEntity(data, 'User', U), userSrc),
      block(`Resource: ${rtype} ${rid}`, findEntity(data, rtype, rid), resSrc),
      block(`Parent: Building ${building.id}`, findEntity(data, 'Building', building.id), buildingSrc),
      block(`Grandparent: Organisation ${org.id}`, findEntity(data, 'Organisation', org.id), orgSrc));
    explain.textContent = 'Hover over or focus an underlined value in the entities.';
  }
  render();
}
