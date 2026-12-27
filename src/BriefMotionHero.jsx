import { useEffect, useId, useRef, useState } from 'react';
import ParticleScene from './ParticleScene.jsx';
import { filterWorkflowScenes, nextWorkflowIndex, SLIDE_DURATION_MS, workflowScenes } from './workflow-scenes.js';

function Arrow({ direction = 'right' }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {direction === 'down' ? <path d="M12 4v15m-6-6 6 6 6-6" /> : <path d="M4 12h15m-6-6 6 6-6 6" />}
  </svg>;
}

function SceneThumbnail({ type }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return <svg viewBox="0 0 240 72" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="scene-thumbnail">
    <defs>
      <linearGradient id={`line-${id}`} x1="0" x2="1" y1="0" y2="1">
        <stop stopColor="#65617b" /><stop offset=".55" stopColor="#c7b9ff" /><stop offset="1" stopColor="#7463ad" />
      </linearGradient>
      <radialGradient id={`glow-${id}`}><stop stopColor="#554586" stopOpacity=".62" /><stop offset="1" stopColor="#181722" stopOpacity="0" /></radialGradient>
    </defs>
    <rect width="240" height="72" fill="#171621" />
    <ellipse cx="128" cy="36" rx="110" ry="58" fill={`url(#glow-${id})`} />
    <g stroke={`url(#line-${id})`} fill="none" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      {type === 'request' && <>
        <path d="M86 9h51l15 15v40H86z M137 9v15h15 M96 31h44 M96 39h39 M96 47h32 M96 55h21" />
        <path d="M78 16h-7v42h8 M160 21h7v35h-7" opacity=".55" />
      </>}
      {type === 'evidence' && <>
        <path d="M66 18h87 M66 27h99 M66 36h87 M66 45h99 M66 54h76" opacity=".55" />
        <rect x="91" y="29" width="49" height="15" rx="3" fill="#8270c2" fillOpacity=".38" />
        <circle cx="156" cy="36" r="12" /><path d="m165 45 10 10" strokeWidth="2" />
      </>}
      {type === 'replies' && <>
        <path d="M69 13h66a8 8 0 0 1 8 8v13a8 8 0 0 1-8 8H91l-13 9v-9h-9a8 8 0 0 1-8-8V21a8 8 0 0 1 8-8z" />
        <path d="M149 28h17a8 8 0 0 1 8 8v13a8 8 0 0 1-8 8h-5v8l-12-8h-38a8 8 0 0 1-8-8" />
        <path d="M76 24h49 M76 31h34 M120 43h38 M120 49h25" opacity=".7" />
      </>}
      {type === 'approval' && <>
        {[15, 21, 27, 33].map((r) => <circle key={r} cx="120" cy="36" r={r} opacity={r === 15 ? 1 : .44} />)}
        <path d="m112 36 6 6 12-14" strokeWidth="2" />
      </>}
    </g>
  </svg>;
}

export default function BriefMotionHero() {
  const heroRef = useRef(null);
  const [selected, setSelected] = useState(0);
  const [category, setCategory] = useState('All');
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [inView, setInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(!document.hidden);
  const [actionHovered, setActionHovered] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = (event) => { setPaused(event.matches); setPlaying(!event.matches); };
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const updateVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', updateVisibility);
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
    }) : null;
    if (heroRef.current) observer?.observe(heroRef.current);
    return () => {
      document.removeEventListener('visibilitychange', updateVisibility);
      observer?.disconnect();
    };
  }, []);
  const advancing = playing && inView && pageVisible && !actionHovered;
  useEffect(() => {
    if (!advancing) return;
    const timer = window.setTimeout(() => setSelected((index) => nextWorkflowIndex(index)), SLIDE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [advancing, selected]);
  const scene = workflowScenes[selected];
  const filtered = filterWorkflowScenes(category);
  function pauseForKeyboard(event) {
    if (event.target.matches(':focus-visible')) setPlaying(false);
  }
  function selectFromLibrary(index) {
    setPlaying(false);
    setSelected(index);
    document.getElementById('top')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  return <>
    <section ref={heroRef} className="motion-hero" aria-label="BriefReady workflow slideshow" aria-roledescription="carousel" onFocusCapture={pauseForKeyboard}>
      <ParticleScene stage={selected} paused={paused} />
      <div className="motion-shade" aria-hidden="true" />
      <div className="motion-layout">
        <div className="motion-detail">
          <div key={selected} className="motion-copy" role="group" aria-live={playing ? 'off' : 'polite'} aria-atomic="true" aria-roledescription="slide" aria-label={`${selected + 1} of ${workflowScenes.length}`}>
            <div className="motion-kicker"><span className="motion-dot" /> {scene.label}</div>
            <h1>{scene.headline}</h1>
            <p>{scene.description}</p>
          </div>
          <div className="motion-actions" onMouseEnter={() => setActionHovered(true)} onMouseLeave={() => setActionHovered(false)}>
            <a className="motion-primary" href={scene.target}>{scene.action} <Arrow /></a>
            <a className="motion-text-link" href={selected === 0 ? '#guide' : '#workspace'}>{selected === 0 ? 'Interactive guide' : 'Open workspace'} <Arrow /></a>
          </div>
          <div className="slide-controls" aria-label="Slideshow controls">
            <button type="button" onClick={() => setSelected((index) => nextWorkflowIndex(index, -1))} aria-label="Previous workflow slide">‹</button>
            <button type="button" className="slide-play" onClick={() => setPlaying((value) => !value)}>{playing ? 'Ⅱ Pause slides' : '▶ Play slides'}</button>
            <button type="button" onClick={() => setSelected((index) => nextWorkflowIndex(index))} aria-label="Next workflow slide">›</button>
          </div>
        </div>
      </div>
      <div className="motion-counter" aria-hidden="true"><b>{String(selected + 1).padStart(2, '0')}</b><span><i key={selected} className={advancing ? 'slide-progress' : ''} style={{ '--slide-duration': `${SLIDE_DURATION_MS}ms` }} /></span>04</div>
      <div className="motion-bottom">
        <button type="button" className="motion-pause" onClick={() => setPaused((value) => !value)} aria-label={paused ? 'Play particle motion' : 'Pause particle motion'}>
          <span aria-hidden="true">{paused ? '▶' : 'Ⅱ'}</span> {paused ? 'Play motion' : 'Pause motion'}
        </button>
        <a href="#workflow-library" className="motion-scroll">Explore workflow <Arrow direction="down" /></a>
      </div>
    </section>
    <section id="workflow-library" className="motion-library" aria-labelledby="workflow-library-title">
      <div className="motion-library-heading">
        <div className="motion-kicker"><span className="motion-dot" /> BRIEFREADY WORKFLOW</div>
        <h2 id="workflow-library-title">Explore the workflow</h2>
        <p>Select a step to open it in the slideshow.</p>
      </div>
        <div className="motion-filters" aria-label="Filter workflow scenes">
          {['All', 'Review', 'Replies', 'Approval'].map((item) => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
        <div className="motion-cards">
          {filtered.map((item) => {
            const index = workflowScenes.indexOf(item);
            return <button key={item.id} type="button" className="motion-card" aria-pressed={index === selected} onClick={() => selectFromLibrary(index)}>
              <SceneThumbnail type={item.id} />
              <span className="motion-card-caption"><span>{item.title}</span><small>{String(index + 1).padStart(2, '0')}</small></span>
            </button>;
          })}
        </div>
    </section>
  </>;
}
