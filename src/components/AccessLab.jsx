import { useEffect, useMemo, useState } from 'react';
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import data from '../lib/access-data.json';
import { decideAll, initialOptions, options, people, requests, sentence } from '../lib/access';

const GLYPH = { allow: '✓', forbid: '✕', none: '–', error: '!' };
const WORD = { allow: 'allowed', forbid: 'denied by a forbid rule', none: 'denied, no rule allows it', error: 'denied, a rule failed' };

let enginePromise = null;
// The engine is about 4 MB, so it loads only on this page, after the first paint.
function loadEngine() {
  if (!enginePromise) {
    const engineUrl = '/cedar/cedar_wasm.js'; // copied from node_modules by scripts/copy-cedar.mjs, not bundled
    enginePromise = import(/* @vite-ignore */ engineUrl).then(async mod => {
      await mod.default({ module_or_path: '/cedar/cedar_wasm_bg.wasm' });
      return mod;
    }).catch(error => { enginePromise = null; throw error; });
  }
  return enginePromise;
}

export function AccessLab() {
  const [settings, setSettings] = useState(initialOptions);
  const [engine, setEngine] = useState(null);
  const [status, setStatus] = useState('loading');
  const [selected, setSelected] = useState({ person: 1, request: 'approve-202' });

  useEffect(() => {
    let live = true;
    loadEngine().then(mod => { if (live) { setEngine(mod); setStatus('ready'); } }, () => { if (live) setStatus('failed'); });
    return () => { live = false; };
  }, []);

  const matrix = useMemo(() => (engine ? decideAll(engine, data, settings) : data.initial), [engine, settings]);
  const cell = matrix[selected.person][selected.request];
  const person = people.find(p => p.id === selected.person);
  const request = requests.find(r => r.id === selected.request);
  const changed = (p, r) => matrix[p][r].outcome !== data.initial[p][r].outcome;
  const changes = people.reduce((n, p) => n + requests.filter(r => changed(p.id, r.id)).length, 0);

  return <div className="access-lab">
    <div className="chart-caption"><span>Six people. Six requests. One set of rules.</span><button className="icon-button reset-button" aria-label="Reset experiment" title="Reset experiment" onClick={() => setSettings(initialOptions)}><ArrowCounterClockwiseIcon size={18} weight="light" /></button></div>
    <div className="access-table-wrap" role="region" aria-label="Access decisions" tabIndex={0}>
      <table className="access-table">
        <thead><tr><th scope="col"><span className="sr-only">Person</span></th>{requests.map(r => <th scope="col" key={r.id}><span>{r.label}</span><small>{r.detail}</small></th>)}</tr></thead>
        <tbody>{people.map(p => <tr key={p.id}>
          <th scope="row"><span>{p.name}</span><small>{p.role}</small></th>
          {requests.map(r => {
            const value = matrix[p.id][r.id];
            const isSelected = selected.person === p.id && selected.request === r.id;
            return <td key={r.id}><button type="button" className={`access-cell is-${value.outcome}${changed(p.id, r.id) ? ' is-changed' : ''}`} aria-pressed={isSelected} aria-label={`${p.name}, ${r.label}: ${WORD[value.outcome]}${changed(p.id, r.id) ? ', changed' : ''}`} onClick={() => setSelected({ person: p.id, request: r.id })}>{GLYPH[value.outcome]}</button></td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
    <fieldset className="access-options" disabled={!engine}>
      <legend className="sr-only">Change the facts and the rules</legend>
      {options.map(option => <label className="checkbox-label" key={option.id}><input type="checkbox" checked={settings[option.id]} onChange={e => setSettings(current => ({ ...current, [option.id]: e.target.checked }))} /> {option.label}</label>)}
    </fieldset>
    <p className="experiment-reading" aria-live="polite"><strong>{person.name} · {request.label}.</strong> {sentence(cell)} {changes ? `${changes} ${changes === 1 ? 'answer has' : 'answers have'} changed since the start.` : ''}</p>
    {cell.policies.length > 0 && <pre className="policy-text" aria-label="The deciding Cedar policy">{cell.policies.map(id => `// ${id}.cedar\n${data.policies[id].trim()}`).join('\n\n')}</pre>}
    <div className="plot-key"><span>✓ allowed</span><span>✕ denied by a forbid</span><span>– no rule allows it</span><span className="engine-status">{status === 'ready' ? `Cedar ${data.cedarVersion}, running in your browser` : status === 'failed' ? 'The engine did not load. Showing the answers computed at build time.' : 'Loading the Cedar engine…'}</span></div>
  </div>;
}
