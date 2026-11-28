// Loads the real Cedar engine (@cedar-policy/cedar-wasm 4.14.0, wasm-bindgen "web" build) once per page.
// The build copies cedar_wasm.js and cedar_wasm_bg.wasm into dist/assets/cedar/.
export const CEDAR_VERSION = '4.14.0';

let pending = null;

// Returns the initialised module namespace (isAuthorized, validate, ...). Retries after a failure.
export function loadCedar(assets) {
  if (!pending) {
    pending = (async () => {
      const base = new URL('cedar/', assets);
      const mod = await import(new URL('cedar_wasm.js', base).href);
      await mod.default({ module_or_path: new URL('cedar_wasm_bg.wasm', base) });
      const v = mod.getCedarSDKVersion();
      if (v !== CEDAR_VERSION) console.warn(`Cedar engine reports ${v}, expected ${CEDAR_VERSION}`);
      return mod;
    })().catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

export async function isAuthorized(assets, call) {
  const cedar = await loadCedar(assets);
  return cedar.isAuthorized(call);
}

export async function validate(assets, schema, staticPolicies) {
  const cedar = await loadCedar(assets);
  return cedar.validate({ schema, policies: { staticPolicies } });
}

// "permit" or "forbid" for a policy text (skips comments and annotations), or "?" if not found.
export function policyEffect(text) {
  const clean = String(text || '')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/@\w+\s*\(\s*"(?:[^"\\]|\\.)*"\s*\)/g, ' ');
  const m = clean.match(/\b(permit|forbid)\s*\(/);
  return m ? m[1] : '?';
}

// Puts an isAuthorized answer into one of the categories the course uses.
//   failure      Cedar refused the request or the entities (nothing evaluated)
//   allow        at least one permit matched and no forbid matched
//   deny-forbid  a forbid matched
//   deny-errors  no permit matched, and some policies were skipped by evaluation errors
//   deny         normal deny: no permit matched
export function classify(answer, policies) {
  if (!answer || answer.type !== 'success') {
    return { kind: 'failure', errors: (answer && answer.errors) || [], warnings: (answer && answer.warnings) || [] };
  }
  const { decision, diagnostics } = answer.response;
  const reason = (diagnostics.reason || []).map((id) => ({ id, effect: policies && id in policies ? policyEffect(policies[id]) : '?' }));
  const errors = diagnostics.errors || [];
  let kind = 'deny';
  if (decision === 'allow') kind = 'allow';
  else if (reason.some((r) => r.effect === 'forbid') || reason.length) kind = 'deny-forbid';
  else if (errors.length) kind = 'deny-errors';
  return { kind, decision, reason, errors, warnings: answer.warnings || [] };
}

export const KIND_TEXT = {
  allow: { title: 'Allow', text: 'At least one permit policy matched and no forbid policy matched.' },
  'deny-forbid': { title: 'Deny: a forbid policy matched', text: 'A forbid overrides every permit.' },
  'deny-errors': { title: 'Deny: no permit matched (some policies skipped)', text: 'One or more policies hit an evaluation error and Cedar skipped them. The rest did not permit the request.' },
  deny: { title: 'Normal deny (no permit matched)', text: 'Cedar evaluated every policy without error and none of the permit policies matched. Deny is the default.' },
  failure: { title: 'Request/entity failure', text: 'Cedar refused to evaluate: the request, context or entities do not parse or do not match the schema. No policy ran. An app must treat this as deny (fail closed).' },
};
