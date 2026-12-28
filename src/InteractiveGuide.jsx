import { useEffect, useState } from 'react';
import { GUIDE_STEPS, guideStepComplete, loadGuideProgress, saveGuideProgress } from './guide-steps.js';

const targets = {
  request: 'project-request', review: 'review-submit', results: 'review-results',
  email: 'client-communication', questions: 'client-questions', approval: 'client-approvals', handoff: 'automation-handoff', sync: 'project-file-sync',
};

const targetRoutes = {
  request: '/workspace#project-request',
  review: '/workspace#review-submit',
  results: '/project/review#review-results',
  email: '/project/conversation#client-communication',
  questions: '/project/conversation#client-questions',
  approval: '/project/approvals#client-approvals',
  handoff: '/project/email#automation-handoff',
  sync: '/workspace#project-file-sync',
};

function goToTarget(action, onNavigate) {
  if (onNavigate && targetRoutes[action]) {
    onNavigate(targetRoutes[action]);
    window.setTimeout(() => {
      const target = document.getElementById(targets[action]);
      if (!target) return;
      if (!target.matches('input,textarea,button,select,a,summary')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }, 100);
    return;
  }
  const target = document.getElementById(targets[action]) || document.getElementById('workspace');
  if (!target) return;
  if (target instanceof HTMLDetailsElement) target.open = true;
  target.scrollIntoView({ block: 'center', behavior: 'auto' });
  if (!target.matches('input,textarea,button,select,a,summary')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

export default function InteractiveGuide({ context, onLoadSample, onNavigate }) {
  const [progress, setProgress] = useState(loadGuideProgress);
  const [showFiles, setShowFiles] = useState(false);
  const [notice, setNotice] = useState('');
  const track = progress.track === 'setup' ? 'setup' : 'review';
  const steps = GUIDE_STEPS[track];
  const index = Math.max(0, Math.min(steps.length - 1, Math.floor(Number(progress.positions?.[track]) || 0)));
  const step = steps[index];
  const scope = track === 'setup' ? 'owner' : context.projectId || 'draft';
  const key = track + ':' + scope;
  const acknowledgements = progress.checks?.[key] || {};
  const complete = (item) => guideStepComplete(item, context, acknowledgements);
  const completed = steps.filter(complete).length;
  const finished = Boolean(progress.finished?.[key]);

  useEffect(() => { saveGuideProgress(progress); }, [progress]);
  function switchTrack(next) {
    setProgress((p) => ({ ...p, track: next })); setShowFiles(false); setNotice('');
  }
  function move(next) {
    setProgress((p) => ({ ...p, positions: { ...p.positions, [track]: next }, finished: { ...p.finished, [key]: false } }));
    setShowFiles(false); setNotice('');
  }
  function acknowledge(value) {
    setProgress((p) => ({ ...p, checks: { ...p.checks, [key]: { ...p.checks?.[key], [step.id]: value } } }));
  }
  function advance(skip = false) {
    if (skip) acknowledge('skipped');
    if (index < steps.length - 1) move(index + 1);
    else {
      const remaining = steps.findIndex((item, i) => i !== index && !complete(item));
      if (remaining !== -1) {
        move(remaining);
        setNotice('Complete or skip the remaining steps before finishing.');
        return;
      }
      setProgress((p) => ({ ...p, finished: { ...p.finished, [key]: true } }));
      setNotice('');
    }
  }
  function reset() {
    setProgress((p) => ({ ...p, positions: { ...p.positions, [track]: 0 },
      checks: { ...p.checks, [key]: {} }, finished: { ...p.finished, [key]: false } }));
    setShowFiles(false); setNotice('');
  }
  function act() {
    if (step.action === 'guideDocs') { setShowFiles((value) => !value); return; }
    if (['results', 'email', 'questions', 'approval', 'handoff'].includes(step.action) && !context.hasReview) {
      setNotice('Review a request first to open this section.'); goToTarget('request', onNavigate); return;
    }
    goToTarget(step.action, onNavigate);
  }
  return <section id="guide" className="interactive-guide card-surface" aria-labelledby="guide-heading">
    <div className="guide-heading">
      <div><div className="eyebrow"><span className="eyebrow-line" />INTERACTIVE GUIDE</div>
        <h2 id="guide-heading">Walk through BriefReady.</h2>
        <p>Follow the steps in your workspace. Your progress is saved in this browser.</p></div>
      <div className="guide-tabs" aria-label="Choose a guide">
        <button type="button" aria-pressed={track === 'review'} onClick={() => switchTrack('review')}>Review a brief</button>
        <button type="button" aria-pressed={track === 'setup'} onClick={() => switchTrack('setup')}>Owner setup</button>
      </div>
    </div>
    <div className="guide-progress">
      <span>{completed} of {steps.length} steps completed or skipped</span>
      <progress value={completed} max={steps.length} aria-label="Guide progress" />
    </div>
    <div className="guide-layout">
      <ol className="guide-steps" aria-label="Guide steps">
        {steps.map((item, i) => <li key={item.id}>
          <button type="button" aria-current={i === index ? 'step' : undefined} onClick={() => move(i)}>
            <span className="guide-number">{complete(item) ? '✓' : String(i + 1).padStart(2, '0')}</span>
            <span>{item.title}{acknowledgements[item.id] === 'skipped' && <small>Skipped</small>}</span>
          </button>
        </li>)}
      </ol>
      <div className="guide-current">
        {finished ? <>
          <span className="tiny-label">GUIDE COMPLETE</span><h3>Walkthrough finished</h3>
          <p>You can return to any step or start the guide again.</p>
          <button className="secondary-button" type="button" onClick={reset}>Restart guide</button>
        </> : <>
          <span className="tiny-label">STEP {index + 1} OF {steps.length}{step.optional ? ' · OPTIONAL' : ''}</span>
          <h3>{step.title}</h3><p>{step.text}</p>
          <div className="guide-actions">
            {step.action === 'health'
              ? <a className="secondary-button" href="/api/health" target="_blank" rel="noopener noreferrer">{step.actionLabel}</a>
              : <button className="secondary-button" type="button" onClick={act}>{step.actionLabel}</button>}
            {step.sample && <button className="quiet-button" type="button" onClick={() => { if (onLoadSample()) goToTarget('request', onNavigate); }}>Load sample request</button>}
            {step.id === 'email' && context.hasReview && <button className="quiet-button" type="button" onClick={() => goToTarget('questions', onNavigate)}>Review questions</button>}
          </div>
          {showFiles && step.action === 'guideDocs' && <ul className="guide-file-list">
            <li>Code.gs → script named Code</li><li>Automation.gs → script named Automation</li>
            <li>ProjectCore.gs → script named ProjectCore</li><li>Sidebar.html → HTML file named Sidebar</li>
            <li>Reload the Sheet and open BriefReady → Open automation dashboard.</li>
          </ul>}
          {step.confirm && <label className="guide-check">
            <input type="checkbox" disabled={['evidence', 'approval'].includes(step.id) && !context.hasReview} checked={acknowledgements[step.id] === 'done'}
              onChange={(event) => acknowledge(event.target.checked ? 'done' : '')} />
            I have completed this step
          </label>}
          <div className="guide-controls">
            <button className="quiet-button" type="button" disabled={index === 0} onClick={() => move(index - 1)}>Previous</button>
            {step.optional && !complete(step) && <button className="quiet-button" type="button" onClick={() => advance(true)}>Skip</button>}
            <button className="primary-button" type="button" disabled={!complete(step)} onClick={() => advance()}>
              {index === steps.length - 1 ? 'Finish guide' : 'Next step'}
            </button>
          </div>
          {!complete(step) && !step.confirm && <p className="guide-hint">Complete the action above to continue.</p>}
        </>}
        {notice && <p role="status">{notice}</p>}
      </div>
    </div>
  </section>;
}
