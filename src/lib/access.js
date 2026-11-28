// The access lab: six people, six requests, one real Cedar engine.
// The schema, policies and entities come from the Caretaker course app (scripts/build-access-data.mjs).
const NS = 'Caretaker';
const uid = (type, id) => ({ type: `${NS}::${type}`, id: String(id) });

export const people = [
  { id: 1, name: 'Alice', role: 'Building admin at Dublin Offices. Viewer at Cork Apartments.' },
  { id: 2, name: 'Bob', role: 'Building admin at Galway Studios, in another company.' },
  { id: 3, name: 'Carol', role: 'Admin of Liffey Estates, which owns Dublin and Cork.' },
  { id: 4, name: 'Dave', role: 'Inspector at Dublin Offices. Reporter at Cork Apartments.' },
  { id: 5, name: 'Nora', role: 'Has an account. No roles anywhere.' },
  { id: 6, name: 'Ravi', role: 'Was a viewer at Galway Studios. Revoked.' },
];

export const requests = [
  { id: 'view-101', label: 'View issue 101', detail: 'Lift stuck, Dublin Offices', action: 'ViewIssue', resource: uid('Issue', 101) },
  { id: 'edit-101', label: 'Edit issue 101', detail: 'Reported by Alice', action: 'UpdateIssue', resource: uid('Issue', 101) },
  { id: 'edit-103', label: 'Edit issue 103', detail: 'Reported by Dave, Cork Apartments', action: 'UpdateIssue', resource: uid('Issue', 103) },
  { id: 'approve-201', label: 'Approve inspection 201', detail: 'Written by Dave', action: 'ApproveInspection', resource: uid('Inspection', 201) },
  { id: 'approve-202', label: 'Approve inspection 202', detail: 'Written by Alice', action: 'ApproveInspection', resource: uid('Inspection', 202) },
  { id: 'grant-admin', label: 'Make Dave a building admin', detail: 'At Dublin Offices', action: 'ManageBuildingRoles', resource: uid('Building', 10), context: { targetUser: uid('User', 4), role: 'building_admin' } },
];

export const options = [
  { id: 'revokeAlice', label: 'Revoke Alice’s admin role at Dublin Offices', initial: false },
  { id: 'daveAdmin', label: 'Make Dave a building admin at Dublin Offices', initial: false },
  { id: 'selfApproval', label: 'Keep the rule: nobody approves their own inspection', initial: true },
];

export const initialOptions = Object.fromEntries(options.map(option => [option.id, option.initial]));

const sameRef = (a, b) => a.type === b.type && a.id === b.id;

// Apply the switches to a copy of the real data. Nothing else changes.
export function scenario(data, settings) {
  const entities = data.entities.map(entity => {
    if (!entity.uid.type.endsWith('::User')) return entity;
    const attrs = { ...entity.attrs, adminBuildings: [...entity.attrs.adminBuildings] };
    const dublin = uid('Building', 10);
    if (settings.revokeAlice && entity.uid.id === '1') attrs.adminBuildings = attrs.adminBuildings.filter(ref => !sameRef(ref, dublin));
    if (settings.daveAdmin && entity.uid.id === '4' && !attrs.adminBuildings.some(ref => sameRef(ref, dublin))) attrs.adminBuildings.push(dublin);
    return { ...entity, attrs };
  });
  const policies = { ...data.policies };
  if (!settings.selfApproval) delete policies['forbid-self-approval'];
  return { entities, policies };
}

export function policyEffect(text) {
  const clean = String(text || '').replace(/\/\/[^\n]*/g, ' ');
  return clean.match(/\b(permit|forbid)\s*\(/)?.[1] || 'permit';
}

// One Cedar call per cell. Returns { [personId]: { [requestId]: { outcome, policies } } }.
export function decideAll(cedar, data, settings) {
  const { entities, policies } = scenario(data, settings);
  const matrix = {};
  for (const person of people) {
    matrix[person.id] = {};
    for (const request of requests) {
      const answer = cedar.isAuthorized({
        principal: uid('User', person.id),
        action: uid('Action', request.action),
        resource: request.resource,
        context: request.context || {},
        schema: data.schema,
        validateRequest: true,
        policies: { staticPolicies: policies },
        entities,
      });
      matrix[person.id][request.id] = summarise(answer, policies);
    }
  }
  return matrix;
}

function summarise(answer, policies) {
  if (answer.type !== 'success') return { outcome: 'error', policies: [] };
  const { decision, diagnostics } = answer.response;
  // Cedar fails closed: an error in any policy is treated as a deny in the app, so the lab shows it too.
  if (diagnostics.errors.length) return { outcome: 'error', policies: diagnostics.errors.map(error => error.policyId) };
  const reasons = [...diagnostics.reason].sort();
  if (decision === 'allow') return { outcome: 'allow', policies: reasons };
  if (reasons.some(id => policyEffect(policies[id]) === 'forbid')) return { outcome: 'forbid', policies: reasons };
  return { outcome: 'none', policies: [] };
}

export function sentence(cell) {
  if (!cell) return '';
  if (cell.outcome === 'allow') return `Allowed by ${cell.policies.join(' and ')}.`;
  if (cell.outcome === 'forbid') return `Denied by ${cell.policies.join(' and ')}. A forbid wins over any permit.`;
  if (cell.outcome === 'none') return 'Denied. No rule allows it, so the answer is no.';
  return 'Denied, because a rule failed to evaluate. The app fails closed.';
}

// Compact form for the homepage: one string per person, one letter per request (Y allow, F forbid, . no rule, ! error).
const LETTER = { allow: 'Y', forbid: 'F', none: '.', error: '!' };
export const OUTCOME = { Y: 'allow', F: 'forbid', '.': 'none', '!': 'error' };
export const compact = matrix => Object.fromEntries(Object.entries(matrix).map(([person, row]) => [person, requests.map(r => LETTER[row[r.id].outcome]).join('')]));
export const variantKey = settings => options.map(option => (settings[option.id] ? '1' : '0')).join('');

// The homepage teaser: one control, four stops. Each stop changes one fact or one rule.
export const whatIfs = [
  { id: 'built', label: 'As built', settings: initialOptions, reading: 'Fifteen rules answer all thirty-six requests.' },
  { id: 'revoke', label: 'Revoke Alice', settings: { ...initialOptions, revokeAlice: true }, reading: 'One role removed. Every answer that came from it goes with it.' },
  { id: 'promote', label: 'Promote Dave', settings: { ...initialOptions, daveAdmin: true }, reading: 'One role added. Dave still cannot approve the inspection he wrote.' },
  { id: 'unforbid', label: 'Drop one rule', settings: { ...initialOptions, selfApproval: false }, reading: 'Without “nobody approves their own work”, Alice approves hers.' },
];
