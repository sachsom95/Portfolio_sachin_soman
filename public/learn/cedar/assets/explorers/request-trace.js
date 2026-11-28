// Request trace: step through one recorded request from cookie to response.
// The Cedar step is re-run live with the real engine and compared with the recorded decision.
import { h, fill, uid, frame, injectCss, loadJson, pretty, notice, engineError } from './common.js';
import { loadCedar } from './cedar-loader.js';

const LAYERS = [
  ['browser', 'Browser'], ['express', 'Express'], ['session', 'Session'], ['database', 'Database'],
  ['mapper', 'Mapper'], ['cedar', 'Cedar'], ['route', 'Route'], ['response', 'Response'],
];
const AUTOPLAY_MS = 3000;

// The recorded Cedar call: a cedar step whose data has principal, action and resource.
const isCall = (s) => s.layer === 'cedar' && s.data && s.data.principal && s.data.action && s.data.resource;
// The recorded decision: { decision, reason } or a full isAuthorized answer.
function recordedDecision(s) {
  const d = s && s.data;
  if (!d) return null;
  if (d.decision) return { decision: d.decision, reason: d.reason || (d.diagnostics && d.diagnostics.reason) || [] };
  if (d.type === 'success' && d.response) return { decision: d.response.decision, reason: d.response.diagnostics.reason || [] };
  return null;
}

export async function mount(el, { assets }) {
  injectCss(assets);
  const root = frame(el, { real: true, intro: 'Step through one request. Each step shows the exact values at that layer. The Cedar call is re-run live in your browser with the real engine.' });
  let trace;
  try { trace = await loadJson(assets, 'request-trace.json'); } catch (e) {
    root.append(notice('error', `The trace data could not load (${e.message}).`));
    return;
  }
  const steps = trace.steps || [];
  if (!steps.length) { root.append(notice('error', 'The trace has no steps.')); return; }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const syncMotion = () => root.classList.toggle('no-motion', reduced.matches);
  syncMotion();
  reduced.addEventListener?.('change', syncMotion);

  let index = 0;
  let timer = null;
  const id = uid('trace');

  const laneButtons = new Map();
  const lane = h('ol', { class: 'xp-lane', 'aria-label': 'Layers' }, LAYERS.map(([key, label]) => {
    const first = steps.findIndex((s) => s.layer === key);
    const b = h('button', { type: 'button', class: key === 'cedar' ? 'cedar' : '', disabled: first < 0, title: first < 0 ? 'No step in this layer' : `Go to the first ${label} step`, onclick: () => { stop(); go(first); } }, label);
    laneButtons.set(key, b);
    return h('li', {}, b);
  }));

  const prevBtn = h('button', { type: 'button', class: 'xp-btn', onclick: () => { stop(); go(index - 1); }, 'aria-controls': `${id}-card` }, '◀ Previous');
  const playBtn = h('button', { type: 'button', class: 'xp-btn', 'aria-pressed': 'false', onclick: () => (timer ? stop() : play()) }, 'Play');
  const nextBtn = h('button', { type: 'button', class: 'xp-btn primary', onclick: () => { stop(); go(index + 1); }, 'aria-controls': `${id}-card` }, 'Next ▶');
  const restartBtn = h('button', { type: 'button', class: 'xp-btn', onclick: () => { stop(); go(0); } }, 'Restart');
  const counter = h('span', { class: 'xp-count', 'aria-live': 'polite' });
  const card = h('div', { class: 'xp-card', id: `${id}-card`, 'aria-live': 'polite' });
  const live = h('div', { class: 'xp-pane soft', style: 'margin-top:12px', 'aria-live': 'polite' }, h('p', { class: 'xp-muted' }, 'Loading the Cedar engine to re-run the recorded call…'));

  root.append(
    h('p', { class: 'xp-small' }, h('strong', {}, trace.title || 'Request trace')),
    lane,
    h('div', { class: 'xp-controls', role: 'group', 'aria-label': 'Trace controls' }, prevBtn, playBtn, nextBtn, restartBtn, counter),
    card, live,
    h('p', { class: 'xp-muted', style: 'margin-top:8px' }, 'Keys when the explorer has focus: Left and Right arrows move between steps, Space plays or pauses.'));
  root.tabIndex = 0;
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', `Request trace: ${trace.title || ''}. Use Left and Right arrows to move, Space to play or pause.`);

  function render() {
    const s = steps[index];
    const layerIdx = LAYERS.findIndex(([k]) => k === s.layer);
    for (const [key, b] of laneButtons) {
      const i = LAYERS.findIndex(([k]) => k === key);
      b.classList.toggle('visited', i <= layerIdx);
      if (key === s.layer) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    }
    counter.textContent = `Step ${index + 1} of ${steps.length}`;
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === steps.length - 1;
    const trusted = s.trusted === true;
    fill(card, 
      h('div', { class: 'xp-row spread', style: 'margin-bottom:6px' },
        h('h3', { style: 'margin:0' }, `${index + 1}. ${s.label}`),
        h('span', {},
          h('span', { class: 'xp-pill' }, (LAYERS[layerIdx] || [s.layer, s.layer])[1]),
          h('span', { class: `xp-pill ${trusted ? 'ok' : 'danger'}` }, trusted ? 'Trusted: server data' : 'Untrusted: client input'))),
      h('p', {}, s.summary || ''),
      s.data !== undefined ? h('pre', { class: 'xp-json', tabindex: '0', 'aria-label': `Data for step ${index + 1}` }, pretty(s.data)) : null);
  }
  function go(i) {
    index = Math.max(0, Math.min(steps.length - 1, i));
    render();
  }
  function play() {
    if (index >= steps.length - 1) go(0);
    playBtn.textContent = 'Pause';
    playBtn.setAttribute('aria-pressed', 'true');
    timer = setInterval(() => {
      if (index >= steps.length - 1) { stop(); return; }
      go(index + 1);
    }, AUTOPLAY_MS);
  }
  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    playBtn.textContent = 'Play';
    playBtn.setAttribute('aria-pressed', 'false');
  }
  root.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, select')) return;
    if (e.key === 'ArrowRight') { stop(); go(index + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { stop(); go(index - 1); e.preventDefault(); }
    else if (e.key === ' ' && !e.target.matches('button')) { (timer ? stop : play)(); e.preventDefault(); }
  });
  go(0);

  // ---- live re-run of the recorded Cedar call
  const callStep = steps.find(isCall);
  const recStep = steps.find((s, i) => s.layer === 'cedar' && recordedDecision(s) && i > steps.indexOf(callStep));
  if (!callStep) { fill(live, notice('warn', 'This trace has no Cedar call to re-run.')); return; }
  let cedar;
  try { cedar = await loadCedar(assets); } catch (e) { fill(live, engineError(e)); return; }
  const call = { ...callStep.data };
  if (!call.policies) {
    // A trace may omit the policy set to stay short; it is then the one in authz-data.json.
    const data = await loadJson(assets, 'authz-data.json');
    call.policies = { staticPolicies: data.policies };
    if (!call.schema) call.schema = data.schema;
  }
  let answer;
  try { answer = cedar.isAuthorized(call); } catch (e) { answer = { type: 'failure', errors: [{ message: String(e.message || e) }] }; }
  const rec = recordedDecision(recStep);
  const goTo = h('button', { type: 'button', class: 'xp-btn small', onclick: () => { stop(); go(steps.indexOf(callStep)); } }, `Show step ${steps.indexOf(callStep) + 1}`);
  if (answer.type !== 'success') {
    fill(live, h('h4', {}, 'Live re-run'), notice('error', 'The engine refused the recorded call: ', answer.errors.map((e) => e.message).join('; ')), goTo);
    return;
  }
  const liveReason = answer.response.diagnostics.reason || [];
  const same = rec && rec.decision === answer.response.decision && [...rec.reason].sort().join() === [...liveReason].sort().join();
  fill(live, 
    h('h4', {}, 'Live re-run with the real engine'),
    h('p', { class: 'xp-small' }, `This page passed the isAuthorized argument from step ${steps.indexOf(callStep) + 1} to Cedar ${cedar.getCedarSDKVersion()} in your browser.`),
    h('p', { class: 'xp-small' },
      'Live decision: ', h('span', { class: `xp-pill ${answer.response.decision === 'allow' ? 'ok' : 'danger'}` }, answer.response.decision),
      ' reason: ', liveReason.length ? liveReason.map((r) => h('span', { class: 'xp-pill' }, r)) : '(none)'),
    rec
      ? h('p', { class: `xp-verdict ${same ? 'allow' : 'deny'}` }, h('strong', {}, same ? `Matches the recorded decision (${rec.decision}, ${rec.reason.join(', ') || 'no reason'}).` : `Does not match the recorded decision (${rec.decision}, ${rec.reason.join(', ') || 'no reason'}).`))
      : notice('warn', 'The trace has no recorded decision to compare with.'),
    goTo);
}
