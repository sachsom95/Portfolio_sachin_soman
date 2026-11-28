import { ArrowUpRightIcon, ArrowLeftIcon } from '@phosphor-icons/react';
import { SignalLab } from './SignalLab';
import { AccessLab } from './AccessLab';
import { Artwork } from './Artwork';
import { about, notes, projects } from '../content/site';

export function ArticleContent({ selected }) {
  const article = [...projects, ...notes, about].find(item => item.id === selected);
  const isLab = selected === 'signal';
  const isAccess = selected === 'access';
  const isProduct = selected === 'guide';
  return <article className="reader document-reader" aria-labelledby="reader-title">
    {selected && <div className="reader-inner">
      <div className="reader-top"><span className="eyebrow">{isLab || isAccess ? 'An experiment from the lab' : isProduct ? 'A small preview · In the works' : article?.kind || article?.kicker}</span><a className="text-link back-link" href="/"><ArrowLeftIcon size={18} weight="light" /> Back home</a></div>
      <h1 id="reader-title">{isLab ? 'Can you find the signal?' : isAccess ? 'Who can open this?' : isProduct ? 'Make the invisible visible.' : article?.name || article?.title}</h1>
      {isAccess ? <>
        <p className="reader-intro">A permission is a question with three parts: who, what, and which one.</p>
        <AccessLab />
        <h2>What you’re seeing</h2><p>Each cell is one real decision. The Cedar policy engine runs in your browser with fifteen rules, six people and four buildings owned by two property companies. A tick means a rule allowed the request. A cross means a forbid rule stopped it. A dash means nothing allowed it, and in Cedar, silence means no.</p>
        <h2>One rule, many doors</h2><p>Switch off the self-approval rule and Alice can approve the inspection she wrote. Make Dave an admin at Dublin Offices and several answers change at once, but he still cannot approve inspection 201, because he wrote it. A permit opens one kind of door for the people it names. A forbid closes that door for everyone, whatever roles they hold. That is the point, and that is the risk.</p>
        <h2>Where the facts come from</h2><p>The rules never change between cells. Only the facts do: which roles a person holds, and who wrote what. In a real app, those facts come from the database on every request, and the engine trusts them completely.</p>
        <p className="small-note">Synthetic people, companies and buildings. The same schema and rules as the course app.</p>
        <div className="reader-links"><a className="text-link" href="/writing/who-says-yes/">Read the note <ArrowUpRightIcon size={18} /></a><a className="text-link" href="/learn/cedar/">Build it yourself: the full course <ArrowUpRightIcon size={18} /></a></div>
      </> : isLab ? <>
        <p className="reader-intro">A measurement is a clue. A hundred measurements can tell a story.</p>
        <SignalLab key="expanded" expanded />
        <h2>What you’re seeing</h2><p>The dots are synthetic measurements of a changing signal. Noise pushes them above or below the true value. The solid line averages the most recent measurements to make the pattern easier to see.</p>
        <h2>Calmer isn’t always better</h2><p>Increase the smoothing window. The line becomes less jumpy, but it also reacts more slowly when the signal changes. Reveal the underlying signal to see that delay. This is a causal moving average: it only uses measurements from the present and past.</p>
        <p className="small-note">Illustrative simulation with a fixed random seed, so you can compare settings fairly.</p>
      </> : isProduct ? <>
        <p className="reader-intro">Interactive engineering notes. A practical idea you can read, play with, and take apart.</p>
        <Artwork className="reader-product-art sketch" src="/art/books.webp" alt="Pencil sketches of a practical guide and a set of templates." />
        <h2>Lesson 01 · From noisy data to a useful signal</h2>
        <p>Start with a changing quantity: a sensor reading, a bike station’s occupancy, or the position of a person’s wrist. A single reading can be unreliable. Look across several readings and a pattern starts to emerge.</p>
        <ol className="lesson-steps"><li><strong>Observe.</strong> Increase the noise in the experiment. Notice how much the individual measurements disagree.</li><li><strong>Estimate.</strong> Average a few readings. Watch the estimate become calmer.</li><li><strong>Question.</strong> Increase the window further. What happens when the real signal changes direction?</li></ol>
        <p>The useful question is no longer “How do I remove all the noise?” It becomes “How much delay can this interaction tolerate?”</p>
        <p className="small-note">This is a sample of a possible guide. The full product is still an idea in progress.</p>
        <a className="text-link" href="/labs/signal/">Try the experiment <ArrowUpRightIcon size={18} /></a>
        <h2>Course · Permissions you can prove</h2>
        <p>Build Caretaker, a small building-maintenance app for property companies, from an empty folder: Express, PostgreSQL and server-rendered pages. When the hand-written permission checks start to hurt, move them to the Cedar policy engine one route at a time, with the same tests passing.</p>
        <ol className="lesson-steps"><li><strong>Build.</strong> Routes, a real database, sessions and logins, with every command and its real output.</li><li><strong>Feel the pain.</strong> Write the role checks by hand, and watch them multiply as buildings and roles grow.</li><li><strong>Prove it.</strong> Move every decision to Cedar policies, then test every person against every request.</li></ol>
        <p className="small-note">Available now, free. 50 lessons in 11 modules. Every output in the course comes from a recorded run.</p>
        <a className="text-link" href="/learn/cedar/">Start the course <ArrowUpRightIcon size={18} /></a>
      </> : article && <>
        <p className="reader-intro">{article.introduction}</p>
        {article.image && <Artwork className="reader-art sketch" src={article.image} alt={article.alt} />}
        {article.paragraphs.map((text, index) => <p key={index}>{text}</p>)}
        {article.stack && <p className="stack-list">{article.stack.join(' / ')}</p>}
        {(article.source || article.extra) && <div className="reader-links">{article.source && <a className="text-link" href={article.source} target="_blank" rel="noreferrer">Explore the code <ArrowUpRightIcon size={18} /></a>}{article.extra && <a className="text-link" href={article.extra.url} target={article.extra.url.startsWith('/') ? undefined : '_blank'} rel={article.extra.url.startsWith('/') ? undefined : 'noreferrer'}>{article.extra.label} <ArrowUpRightIcon size={18} /></a>}</div>}
        {selected === 'about' && <div className="reader-links"><a className="text-link" href="https://github.com/sachsom95" target="_blank" rel="noreferrer">GitHub <ArrowUpRightIcon size={18} /></a><a className="text-link" href="https://www.linkedin.com/in/sachin-soman/" target="_blank" rel="noreferrer">Say hello on LinkedIn <ArrowUpRightIcon size={18} /></a></div>}
      </>}
    </div>}
  </article>;
}
