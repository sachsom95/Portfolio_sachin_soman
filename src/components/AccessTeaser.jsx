import { useState } from 'react';
import { ArrowCounterClockwiseIcon, ArrowRightIcon } from '@phosphor-icons/react';
import data from '../lib/access-data.json';
import { OUTCOME, people, requests, variantKey, whatIfs } from '../lib/access';

const SHORT = ['View 101', 'Edit 101', 'Edit 103', 'Approve 201', 'Approve 202', 'Grant admin'];
const GLYPH = { allow: '✓', forbid: '✕', none: '–', error: '!' };
const WORD = { allow: 'allowed', forbid: 'denied by a forbid rule', none: 'denied, no rule allows it', error: 'denied' };

// Homepage version of the access lab. The answers were computed by Cedar when the site was built,
// so this section stays light; the lab page runs the engine live.
export function AccessTeaser() {
  const [stop, setStop] = useState(0);
  const whatIf = whatIfs[stop];
  const rows = data.variants[variantKey(whatIf.settings)];
  const base = data.variants[variantKey(whatIfs[0].settings)];
  const changed = people.reduce((n, p) => n + [...rows[p.id]].filter((letter, i) => letter !== base[p.id][i]).length, 0);
  return <div className="access-teaser">
    <div className="chart-caption"><span>Who can do what?</span><button className="icon-button reset-button" aria-label="Reset experiment" title="Reset experiment" onClick={() => setStop(0)}><ArrowCounterClockwiseIcon size={18} weight="light" /></button></div>
    <table className="teaser-grid">
      <caption className="sr-only">Six people and six requests. {whatIf.label}.</caption>
      <thead><tr><th scope="col"><span className="sr-only">Person</span></th>{SHORT.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{people.map(p => <tr key={p.id}>
        <th scope="row">{p.name}</th>
        {[...rows[p.id]].map((letter, i) => {
          const outcome = OUTCOME[letter];
          const isChanged = letter !== base[p.id][i];
          return <td key={requests[i].id} className={`is-${outcome}${isChanged ? ' is-changed' : ''}`} aria-label={`${p.name}, ${requests[i].label}: ${WORD[outcome]}${isChanged ? ', changed' : ''}`}>{GLYPH[outcome]}</td>;
        })}
      </tr>)}</tbody>
    </table>
    <div className="range-row"><label htmlFor="what-if">What if</label><input id="what-if" type="range" min="0" max={whatIfs.length - 1} step="1" value={stop} onChange={e => setStop(Number(e.target.value))} aria-valuetext={whatIf.label} /><output htmlFor="what-if">{whatIf.label}</output></div>
    <p className="teaser-reading" aria-live="polite">{whatIf.reading}{changed ? ` ${changed} ${changed === 1 ? 'answer changes' : 'answers change'}.` : ''}</p>
    <div className="chart-foot"><span>✓ allowed · ✕ a forbid rule · – no rule</span><a className="quiet-link" href="/labs/access/">Try more <ArrowRightIcon size={16} /></a></div>
  </div>;
}
