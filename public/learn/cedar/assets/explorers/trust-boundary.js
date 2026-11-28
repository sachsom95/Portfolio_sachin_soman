// Trust boundaries: an attacker-crafted POST /issues. Let forged fields leak into the Cedar entities
// and compare the real engine's decision with the server-derived path.
import { h, fill, uid, frame, injectCss, loadJson, pretty, clone, notice, engineError, renderVerdict, euid, action, findEntity, withEntity, mkRef, refStyle, refOf, ROLE_ATTR, buildingName } from './common.js';
import { loadCedar, classify } from './cedar-loader.js';

export async function mount(el, { assets }) {
  injectCss(assets);
  const root = frame(el, { real: true, intro: 'An attacker controls everything in the request. Choose which client-sent fields leak into the authorization data, and compare the decisions of the real Cedar engine.' });
  let data, cedar;
  try { data = await loadJson(assets, 'authz-data.json'); } catch (e) { root.append(notice('error', `The authorization data could not load (${e.message}).`)); return; }
  try { cedar = await loadCedar(assets); } catch (e) { root.append(engineError(e)); return; }
  const style = refStyle(data);
  const id = uid('tb');

  // ---- controls
  const sessionSel = h('select', { id: `${id}-s`, onchange: update }, data.users.map((u) => h('option', { value: String(u.id) }, `${u.name} (user ${u.id})`)));
  const headerIn = h('input', { type: 'text', id: `${id}-h`, value: '2', spellcheck: false, oninput: update, class: 'xp-mono' });
  const buildingSel = h('select', { id: `${id}-building`, onchange: update, value: '30' }, data.buildings.map((s) => h('option', { value: String(s.id) }, `${s.id} (${s.name})`)));
  const roleSel = h('select', { id: `${id}-role`, onchange: update, value: 'building_admin' }, Object.keys(ROLE_ATTR).map((r) => h('option', { value: r }, r)));
  const adminTa = h('textarea', { id: `${id}-as`, rows: 2, spellcheck: false, oninput: update, value: '["30"]' });
  const leak = {
    header: h('input', { type: 'checkbox', onchange: update }),
    role: h('input', { type: 'checkbox', onchange: update }),
    adminBuildings: h('input', { type: 'checkbox', onchange: update }),
  };
  const leakLabel = (box, text) => h('label', { class: 'xp-check xp-small', style: 'margin-top:4px' }, box, text);
  const rawPre = h('pre', { class: 'xp-json', 'aria-label': 'The raw request' });
  const serverBox = h('div');
  const resultServer = h('div', { 'aria-live': 'polite' });
  const resultLeak = h('div', { 'aria-live': 'polite' });
  const leakPre = h('pre', { class: 'xp-json', tabindex: '0', 'aria-label': 'Principal entity that Cedar receives on the leaky path' });
  const leakList = h('ul', { class: 'xp-errors' });

  root.append(
    h('div', { class: 'xp-cols' },
      h('section', { class: 'xp-pane untrusted', 'aria-label': 'Client sent (untrusted)' },
        h('h3', {}, h('span', { class: 'xp-pill danger' }, 'Untrusted'), ' Client sent'),
        h('p', { class: 'xp-small' }, h('code', {}, 'POST /issues'), ' with a valid session cookie and these extra fields:'),
        h('div', { class: 'xp-field xp-leak' }, h('label', { for: headerIn.id }, 'Header X-User-Id'), headerIn,
          leakLabel(leak.header, 'Let the client-sent X-User-Id leak into Cedar (use it as the principal)')),
        h('div', { class: 'xp-field xp-leak' }, h('label', { for: roleSel.id }, 'Hidden form field role'), roleSel,
          leakLabel(leak.role, 'Let the client-sent role leak into Cedar (add building_id to the matching role set)')),
        h('div', { class: 'xp-field xp-leak' }, h('label', { for: adminTa.id }, 'Body field adminBuildings (JSON array of building ids)'), adminTa,
          leakLabel(leak.adminBuildings, 'Let the client-sent adminBuildings leak into Cedar (merge into the principal entity)')),
        h('div', { class: 'xp-field' }, h('label', { for: buildingSel.id }, 'Body field building_id (where to create the issue)'), buildingSel,
          h('p', { class: 'xp-muted', style: 'margin:2px 0 0' }, 'building_id is untrusted too, but it only chooses the target. The server loads that building row and its organisation from the database, and Cedar decides.')),
        h('details', {}, h('summary', {}, 'Raw request'), rawPre)),
      h('section', { class: 'xp-pane trusted', 'aria-label': 'Server derives (trusted)' },
        h('h3', {}, h('span', { class: 'xp-pill ok' }, 'Trusted'), ' Server derives'),
        h('div', { class: 'xp-field' }, h('label', { for: sessionSel.id }, 'Signed-in user (from the signed session cookie)'), sessionSel),
        serverBox)),
    h('div', { class: 'xp-cols', style: 'margin-top:14px' },
      h('div', { class: 'xp-pane' }, h('h3', {}, 'Server-derived path (default)'), resultServer),
      h('div', { class: 'xp-pane' }, h('h3', {}, 'Path with the leaked fields'), resultLeak, h('p', { class: 'xp-small', style: 'margin-top:8px' }, h('strong', {}, 'Leaked into the entities')), leakList,
        h('details', {}, h('summary', {}, 'Principal entity on this path'), leakPre))),
    notice('trust', h('strong', {}, 'Cedar evaluates the data it is given; it cannot detect false attributes that have the correct shape. '),
      'A forged adminBuildings entry is a valid Set<Building>, so the engine uses it. The server must build the principal, the resource and every attribute from the session and its own database.'));

  function call(principalId, entities) {
    const c = {
      principal: euid('User', principalId), action: action('CreateIssue'), resource: euid('Building', buildingSel.value), context: {},
      schema: data.schema, validateRequest: true, policies: { staticPolicies: data.policies }, entities,
    };
    let answer;
    try { answer = cedar.isAuthorized(c); } catch (e) { answer = { type: 'failure', errors: [{ message: String(e.message || e) }] }; }
    return classify(answer, data.policies);
  }

  function addBuilding(entity, attr, buildingId) {
    const list = entity.attrs[attr] || [];
    if (!list.some((v) => refOf(v) && refOf(v).id === String(buildingId))) list.push(mkRef(style, 'Building', buildingId));
    entity.attrs[attr] = list;
  }

  function update() {
    const sessionId = sessionSel.value;
    const building = data.buildings.find((s) => String(s.id) === buildingSel.value);
    rawPre.textContent = `POST /issues HTTP/1.1\nHost: localhost:3000\nCookie: connect.sid=s%3A…(signed)\nX-User-Id: ${headerIn.value}\nContent-Type: application/x-www-form-urlencoded\n\n` +
      `_csrf=…&title=Test&priority=low&building_id=${buildingSel.value}&role=${encodeURIComponent(roleSel.value)}&adminBuildings=${encodeURIComponent(adminTa.value)}`;

    // Server-derived path: principal from the session, entities from the database export.
    const serverEntity = findEntity(data, 'User', sessionId);
    fill(serverBox, 
      h('ul', { class: 'xp-errors' },
        h('li', {}, 'principal: ', h('code', {}, `User "${sessionId}"`), ' from the session row (userId)'),
        h('li', {}, 'action: ', h('code', {}, 'CreateIssue'), ' fixed by the route'),
        h('li', {}, 'resource: ', h('code', {}, `Building "${building.id}"`), ` loaded from the buildings row; parent Organisation "${building.organisation_id}" from buildings.organisation_id`),
        h('li', {}, 'principal attributes: from memberships and building_role_assignments rows')),
      h('details', {}, h('summary', {}, 'Principal entity from the database'), h('pre', { class: 'xp-json' }, pretty(serverEntity))));
    fill(resultServer, ...renderVerdict(call(sessionId, data.entities)));

    // Leaky path.
    const notes = [];
    let principalId = sessionId;
    if (leak.header.checked) {
      principalId = headerIn.value.trim();
      notes.push(`principal is User "${principalId}" (from the X-User-Id header, not the session)`);
    }
    const base = findEntity(data, 'User', principalId);
    let entities = data.entities;
    let entity = null;
    if (base) {
      entity = clone(base);
      if (leak.role.checked) {
        addBuilding(entity, ROLE_ATTR[roleSel.value], building.id);
        notes.push(`${ROLE_ATTR[roleSel.value]} gains Building "${building.id}" (from the role=${roleSel.value} field)`);
      }
      if (leak.adminBuildings.checked) {
        let parsed;
        try { parsed = JSON.parse(adminTa.value); } catch (e) { parsed = e; }
        if (!Array.isArray(parsed) || parsed.some((x) => typeof x !== 'string' && typeof x !== 'number')) {
          notes.push(`adminBuildings field ignored: it is not a JSON array of ids${parsed instanceof Error ? ` (${parsed.message})` : ''}`);
        } else {
          parsed.forEach((sid) => addBuilding(entity, 'adminBuildings', sid));
          notes.push(`adminBuildings gains ${parsed.map((s) => `Building "${s}"`).join(', ') || 'nothing'} (from the adminBuildings field)`);
        }
      }
      entities = withEntity(data.entities, entity);
    } else if (leak.role.checked || leak.adminBuildings.checked) {
      notes.push(`User "${principalId}" does not exist, so there is no entity to change`);
    }
    if (!notes.length) notes.push('nothing: this path is the same as the server-derived path');
    fill(leakList, ...notes.map((n) => h('li', {}, n)));
    leakPre.textContent = entity ? pretty(entity) : `(no entity for User "${principalId}")`;
    const c = call(principalId, entities);
    fill(resultLeak, ...renderVerdict(c));
    if (c.kind === 'allow' && notes.length && !notes[0].startsWith('nothing')) {
      resultLeak.append(notice('error', `Forged data reached Cedar and the engine allowed the request: an issue would be created at ${buildingName(data, building.id)}.`));
    }
  }

  sessionSel.value = '1';
  update();
}
