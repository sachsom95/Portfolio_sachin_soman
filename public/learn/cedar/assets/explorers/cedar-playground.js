// Cedar playground: edit policies, schema, entities and a request; evaluate and validate with the real engine.
import { h, fill, uid, frame, injectCss, loadJson, pretty, clone, notice, engineError, renderVerdict, mkRef, refStyle, euid, action } from './common.js';
import { loadCedar, classify, policyEffect } from './cedar-loader.js';

const ref = (type, id) => ({ __entity: { type: `Caretaker::${type}`, id: String(id) } });

async function buildPresets(assets) {
  const presets = {
    'm06-hello': {
      label: 'Module 6: hello Cedar (no schema)',
      note: 'One policy and four entities, no schema. User 1 may view issues at buildings 10 and 20.',
      policies: { 'view-issue': 'permit (principal, action == Caretaker::Action::"ViewIssue", resource)\nwhen { principal.issueViewerBuildings.contains(resource.building) };' },
      schema: '',
      entities: [
        { uid: euid('User', 1), attrs: { issueViewerBuildings: [ref('Building', 10), ref('Building', 20)] }, parents: [] },
        { uid: euid('User', 2), attrs: { issueViewerBuildings: [ref('Building', 30)] }, parents: [] },
        { uid: euid('Issue', 101), attrs: { building: ref('Building', 10) }, parents: [] },
        { uid: euid('Issue', 105), attrs: { building: ref('Building', 30) }, parents: [] },
      ],
      request: { principal: euid('User', 1), action: action('ViewIssue'), resource: euid('Issue', 101), context: {} },
    },
  };
  let data;
  try { data = await loadJson(assets, 'authz-data.json'); } catch (e) { return { presets, dataError: e }; }
  const base = (label, note, request, entities = data.entities) => ({ label, note, policies: clone(data.policies), schema: data.schema, entities: clone(entities), request });
  presets['final-view-issue'] = base('Final app: Alice views issue 101', 'All policies, the schema and the entities of the final application.',
    { principal: euid('User', 1), action: action('ViewIssue'), resource: euid('Issue', 101), context: {} });
  presets['final-self-approval'] = base('Final app: Alice approves her own inspection 202', 'Alice is building_admin at building 10, so a permit matches. The forbid for self-approval overrides it.',
    { principal: euid('User', 1), action: action('ApproveInspection'), resource: euid('Inspection', 202), context: {} });
  presets['final-missing-entity'] = base('Final app: unknown user 99', 'User 99 is not in the entities. Policies that read its attributes hit evaluation errors and Cedar skips them.',
    { principal: euid('User', 99), action: action('ViewIssue'), resource: euid('Issue', 101), context: {} });
  const forged = clone(data.entities);
  const alice = forged.find((e) => e.uid.type === 'Caretaker::User' && e.uid.id === '1');
  if (alice) alice.attrs.adminBuildings = [...(alice.attrs.adminBuildings || []), mkRef(refStyle(data), 'Building', 30)];
  presets['forged-admin'] = base('Forged data: Alice with a false adminBuildings entry', 'Alice\'s adminBuildings now contains Building 30 (Harbour Lets). The data has the correct shape, so Cedar allows. Cedar cannot know that the data is false; the server must supply the truth.',
    { principal: euid('User', 1), action: action('ViewIssue'), resource: euid('Issue', 105), context: {} }, forged);
  return { presets, data };
}

export async function mount(el, { preset, assets }) {
  injectCss(assets);
  const root = frame(el, { real: true, intro: 'Edit the policies, the schema, the entities and the request. Evaluate asks the real Cedar engine for a decision. Validate type-checks the policies against the schema.' });
  root.append(h('p', { class: 'xp-muted' }, 'Loading presets…'));
  const { presets, dataError } = await buildPresets(assets);
  root.lastChild.remove();
  if (dataError) root.append(notice('warn', `The final-app presets are not available (${dataError.message}). The module 6 preset still works.`));

  let current = presets[preset] ? preset : presets['final-view-issue'] ? 'final-view-issue' : 'm06-hello';
  let policyList = [];
  const idp = uid('pg');

  const presetSel = h('select', { id: idp, onchange: () => { current = presetSel.value; load(); } },
    Object.entries(presets).map(([k, p]) => h('option', { value: k }, p.label)));
  const presetNote = h('p', { class: 'xp-small xp-muted' });
  const policiesBox = h('div', { class: 'xp-scroll' });
  const schemaTa = h('textarea', { rows: 10, spellcheck: false });
  const entitiesTa = h('textarea', { rows: 12, spellcheck: false });
  const requestTa = h('textarea', { rows: 9, spellcheck: false });
  const validateReq = h('input', { type: 'checkbox', checked: true });
  const result = h('div', { class: 'xp-pane', 'aria-live': 'polite', 'aria-atomic': 'true' }, h('p', { class: 'xp-muted' }, 'Press Evaluate or Validate to see a result.'));

  function renderPolicies() {
    policiesBox.innerHTML = '';
    policyList.forEach((p, i) => {
      const effect = h('span', { class: 'xp-pill' });
      const setEffect = () => { const e = policyEffect(p.text); effect.textContent = e; effect.className = `xp-pill ${e === 'forbid' ? 'danger' : e === 'permit' ? 'ok' : 'warn'}`; };
      const idInput = h('input', { type: 'text', value: p.id, 'aria-label': `Policy ${i + 1} id`, spellcheck: false, oninput: () => { p.id = idInput.value; } });
      const ta = h('textarea', { rows: Math.min(10, p.text.split('\n').length + 1), spellcheck: false, 'aria-label': `Policy ${i + 1} text`, oninput: () => { p.text = ta.value; setEffect(); } });
      ta.value = p.text;
      setEffect();
      policiesBox.append(h('div', { class: 'xp-policy' },
        h('div', { class: 'xp-row', style: 'margin-bottom:6px' }, h('span', { class: 'xp-small' }, 'id'), idInput, effect,
          h('button', { type: 'button', class: 'xp-btn small danger', 'aria-label': `Remove policy ${p.id || i + 1}`, onclick: () => { policyList.splice(i, 1); renderPolicies(); } }, 'Remove')),
        ta));
    });
    if (!policyList.length) policiesBox.append(h('p', { class: 'xp-muted' }, 'No policies. Cedar denies every request when no policy permits it.'));
  }

  function load() {
    const p = presets[current];
    presetSel.value = current;
    presetNote.textContent = p.note;
    policyList = Object.entries(p.policies).map(([id, text]) => ({ id, text }));
    renderPolicies();
    schemaTa.value = p.schema;
    entitiesTa.value = pretty(p.entities);
    requestTa.value = pretty(p.request);
    validateReq.checked = true;
    fill(result, h('p', { class: 'xp-muted' }, `Preset loaded: ${p.label}. Press Evaluate or Validate.`));
  }

  function collectPolicies() {
    const out = {};
    const problems = [];
    policyList.forEach((p, i) => {
      const id = p.id.trim();
      if (!id) problems.push(`Policy ${i + 1} has no id.`);
      else if (id in out) problems.push(`The policy id "${id}" is used twice.`);
      else out[id] = p.text;
    });
    return { policies: out, problems };
  }

  function parseJson(label, text) {
    try { return { value: JSON.parse(text) }; } catch (e) { return { error: `${label} is not valid JSON: ${e.message}` }; }
  }

  function inputError(messages) {
    fill(result, h('p', { class: 'xp-verdict failure' }, h('strong', {}, 'Input error (not sent to Cedar)')),
      h('ul', { class: 'xp-errors' }, messages.map((m) => h('li', {}, m))));
  }

  async function evaluate() {
    const { policies, problems } = collectPolicies();
    const ent = parseJson('Entities', entitiesTa.value);
    const req = parseJson('Request', requestTa.value);
    const errs = [...problems, ent.error, req.error].filter(Boolean);
    if (!errs.length) {
      if (!Array.isArray(ent.value)) errs.push('Entities must be a JSON array of entities.');
      for (const k of ['principal', 'action', 'resource']) if (!req.value || typeof req.value[k] !== 'object' || !req.value[k]) errs.push(`The request needs a "${k}" object, for example {"type": "Caretaker::User", "id": "1"}.`);
      if (req.value && req.value.context !== undefined && (typeof req.value.context !== 'object' || Array.isArray(req.value.context) || req.value.context === null)) errs.push('The request "context" must be a JSON object.');
    }
    if (errs.length) return inputError(errs);
    let cedar;
    try { cedar = await loadCedar(assets); } catch (e) { fill(result, engineError(e)); return; }
    const call = { principal: req.value.principal, action: req.value.action, resource: req.value.resource, context: req.value.context || {}, policies: { staticPolicies: policies }, entities: ent.value };
    if (schemaTa.value.trim()) { call.schema = schemaTa.value; call.validateRequest = validateReq.checked; }
    let answer;
    try { answer = cedar.isAuthorized(call); } catch (e) { answer = { type: 'failure', errors: [{ message: String(e.message || e) }] }; }
    const c = classify(answer, policies);
    fill(result, h('h3', {}, 'Evaluate result'), ...renderVerdict(c),
      c.warnings.length ? h('p', { class: 'xp-small' }, 'Warnings: ', c.warnings.map((w) => w.message).join('; ')) : null,
      current === 'forged-admin' && c.kind === 'allow' ? notice('trust', 'Cedar evaluated the data it was given. It cannot detect a false attribute that has the correct shape. The server must build entities from its own database, never from the request.') : null,
      h('details', {}, h('summary', {}, 'Raw answer from isAuthorized'), h('pre', { class: 'xp-json' }, pretty(answer))));
  }

  async function runValidate() {
    const { policies, problems } = collectPolicies();
    if (problems.length) return inputError(problems);
    if (!schemaTa.value.trim()) {
      fill(result, h('h3', {}, 'Validate result'), notice('info', 'Validation needs a schema. This preset has none, so Cedar cannot check attribute names or types. Typos only show up at evaluation time, as evaluation errors.'));
      return;
    }
    let cedar;
    try { cedar = await loadCedar(assets); } catch (e) { fill(result, engineError(e)); return; }
    let answer;
    try { answer = cedar.validate({ schema: schemaTa.value, policies: { staticPolicies: policies } }); } catch (e) { answer = { type: 'failure', errors: [{ message: String(e.message || e) }] }; }
    const parts = [h('h3', {}, 'Validate result')];
    if (answer.type !== 'success') {
      parts.push(h('p', { class: 'xp-verdict failure' }, h('strong', {}, 'Parse failure: the schema or a policy does not parse')),
        h('ul', { class: 'xp-errors' }, answer.errors.map((e) => h('li', {}, e.message, e.help ? h('div', { class: 'xp-muted' }, 'Help: ', e.help) : null))));
    } else if (answer.validationErrors.length) {
      parts.push(h('p', { class: 'xp-verdict invalid' }, h('strong', {}, `Validation error (${answer.validationErrors.length})`)),
        h('p', { class: 'xp-small' }, 'The policies parse, but they do not type-check against the schema. Fix these before you deploy the policies.'),
        h('ul', { class: 'xp-errors' }, answer.validationErrors.map((e) => h('li', {}, h('code', {}, e.policyId), ': ', e.error.message, e.error.help ? h('div', { class: 'xp-muted' }, 'Help: ', e.error.help) : null))));
    } else {
      parts.push(h('p', { class: 'xp-verdict allow' }, h('strong', {}, 'Valid')), h('p', { class: 'xp-small' }, `All ${Object.keys(policies).length} policies type-check against the schema.`));
    }
    const warns = answer.type === 'success' ? [...answer.validationWarnings.map((w) => `${w.policyId}: ${w.error.message}`), ...answer.otherWarnings.map((w) => w.message)] : [];
    if (warns.length) parts.push(h('p', { class: 'xp-small' }, h('strong', {}, 'Warnings')), h('ul', { class: 'xp-errors' }, warns.map((w) => h('li', {}, w))));
    fill(result, ...parts);
  }

  root.append(
    h('div', { class: 'xp-row', style: 'margin-bottom:6px' },
      h('label', { for: idp }, 'Preset'), presetSel,
      h('button', { type: 'button', class: 'xp-btn', onclick: load }, 'Reset preset')),
    presetNote,
    h('div', { class: 'xp-cols' },
      h('div', { class: 'xp-pane' }, h('h3', {}, 'Policies'), policiesBox,
        h('button', { type: 'button', class: 'xp-btn small', onclick: () => { policyList.push({ id: `policy-${policyList.length + 1}`, text: 'permit (principal, action, resource);' }); renderPolicies(); policiesBox.querySelector('.xp-policy:last-child input')?.focus(); } }, 'Add policy')),
      h('div', { class: 'xp-stack' },
        h('div', { class: 'xp-pane' }, h('label', { for: `${idp}-req` }, 'Request: principal, action, resource and context (JSON)'), Object.assign(requestTa, { id: `${idp}-req` })),
        h('div', { class: 'xp-pane' }, h('label', { for: `${idp}-ent` }, 'Entities (JSON array)'), Object.assign(entitiesTa, { id: `${idp}-ent` })))),
    h('div', { class: 'xp-pane', style: 'margin-top:14px' },
      h('label', { for: `${idp}-schema` }, 'Schema (Cedar schema text; leave empty for no schema)'), Object.assign(schemaTa, { id: `${idp}-schema` }),
      h('label', { class: 'xp-check', style: 'margin-top:6px' }, validateReq, 'Validate the request and entities against the schema (validateRequest)')),
    h('div', { class: 'xp-row', style: 'margin:14px 0' },
      h('button', { type: 'button', class: 'xp-btn primary', onclick: evaluate }, 'Evaluate'),
      h('button', { type: 'button', class: 'xp-btn', onclick: runValidate }, 'Validate')),
    result,
    h('ul', { class: 'xp-legend', 'aria-label': 'Result kinds' },
      h('li', {}, h('strong', {}, 'Validation error'), ': a policy does not type-check against the schema (Validate).'),
      h('li', {}, h('strong', {}, 'Evaluation error (policy skipped)'), ': a policy failed at run time, for example a missing entity.'),
      h('li', {}, h('strong', {}, 'Request/entity failure'), ': Cedar refused the input; nothing was evaluated.'),
      h('li', {}, h('strong', {}, 'Normal deny'), ': every policy ran and no permit matched.')));
  load();
  // Warm the engine so the first click is fast; errors are reported on click.
  loadCedar(assets).catch(() => {});
}
