import { DECISION_FIELDS } from './contracts.js';

const FIELD_LABELS = new Map(DECISION_FIELDS);
const VAGUE_TERMS = /\b(modern|contemporary|sleek|clean|simple|quickly|asap|soon|user[- ]friendly|intuitive|robust|beautiful|high[- ]quality|easy to use)\b/gi;
const RELATIVE_DATE_PATTERN = /\b(?:within (?:a|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:day|week|month)s?|in (?:a|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:day|week|month)s?|next week|this (?:week|month|friday|monday)|end of (?:the )?(?:week|month))\b/gi;
const DATE_PATTERN = /\b(?:\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{4}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2},?\s+\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/gi;

function makePoint(category, title, status, value, evidence, note = '') {
  return { id: '', category, title, status, value, evidence: evidence ? (Array.isArray(evidence) ? evidence : [evidence]) : [], note };
}

export function analyzeLocally(source) {
  const points = [];
  const decisions = Object.fromEntries(DECISION_FIELDS.map(([key, label]) => [key, {
    key, label, status: 'Missing', value: null, evidence: [], note: 'This decision was not stated in the request.',
  }]));

  const setDecision = (key, status, value, evidence, note = '') => {
    const existing = decisions[key];
    if (existing.status === 'Unclear') return;
    if (existing.status === 'Confirmed' && status === 'Confirmed') {
      decisions[key] = { ...existing, status: 'Unclear', value: null, evidence: [...new Set([...existing.evidence, evidence])], note: 'More than one candidate was found; confirm which one applies.' };
      return;
    }
    decisions[key] = { key, label: FIELD_LABELS.get(key), status, value: status === 'Confirmed' ? value : null, evidence: evidence ? [evidence] : [], note };
  };

  const deliverablePattern = /\b(?:website|web\s+site|web\s+app|mobile\s+app|landing\s+page|logo|brand\s+identity|dashboard|presentation|report|online\s+store|e[- ]commerce\s+site)\b/i;
  const deliverable = source.match(deliverablePattern);
  const pageCount = source.match(/\b\d+\s*[- ]?pages?\b/i);
  if (deliverable || pageCount) {
    const exact = pageCount && deliverable
      ? source.slice(Math.min(pageCount.index, deliverable.index), Math.max(pageCount.index + pageCount[0].length, deliverable.index + deliverable[0].length))
      : (pageCount || deliverable)[0];
    const value = exact.trim();
    points.push(makePoint('Deliverable', 'Requested deliverable', 'Confirmed', value, exact));
    setDecision('deliverables', 'Confirmed', value, exact, 'Copied from the request.');
  }

  const feature = source.match(/\b(?:must\s+include|should\s+include|include(?:s|d)?|must\s+have|should\s+have)\s+[^.!?\n]{2,100}/i);
  if (feature) {
    const evidence = feature[0].trim();
    const value = evidence.replace(/^.*?\b(?:include(?:s|d)?|have)\s+/i, '').trim();
    points.push(makePoint('Feature', 'Requested feature', 'Confirmed', value || evidence, evidence));
    setDecision('features', 'Confirmed', value || evidence, evidence, 'Copied from the request.');
  }

  const responsibility = source.match(/\b(?:we|i|our team|the client|client|you)\s+(?:can|will|shall|must)\s+(?:provide|supply|write|deliver|review|approve|create|handle|own|send)\b[^.!?\n]{0,100}/i);
  if (responsibility) {
    const evidence = responsibility[0].trim();
    points.push(makePoint('Responsibility', 'Stated responsibility', 'Confirmed', evidence, evidence));
    setDecision('responsibilities', 'Confirmed', evidence, evidence, 'Copied from the request.');
    if (/copy|content|image|asset|photo|text/i.test(evidence)) {
      const suppliesContent = /\b(?:provide|supply|write|create|send|deliver)\b/i.test(evidence);
      setDecision('content', suppliesContent ? 'Confirmed' : 'Unclear', suppliesContent ? evidence : null, evidence, suppliesContent ? 'A party explicitly offered to provide or create the content.' : 'The request mentions content, but the provider or approval owner may still need clarification.');
    }
  }
  const contentPhrase = source.match(/\b(?:copy|content|images|photos|assets|text)\b/i);
  if (contentPhrase && decisions.content.status === 'Missing') {
    const evidence = contentPhrase[0];
    points.push(makePoint('Responsibility', 'Content is mentioned; ownership is unclear', 'Unclear', null, evidence, 'The request names content but does not say who supplies or approves it.'));
    setDecision('content', 'Unclear', null, evidence, 'The request mentions content without settling its owner or timing.');
  }

  const acceptance = source.match(/\b(?:acceptance criteria|done when|complete when|success means|must pass|approved when)\b[^.!?\n]{0,120}/i);
  if (acceptance) {
    const evidence = acceptance[0].trim();
    points.push(makePoint('Acceptance', 'Completion criteria', 'Confirmed', evidence, evidence));
    setDecision('acceptance', 'Confirmed', evidence, evidence, 'Copied from the request.');
  }

  const constraint = source.match(/\b(?:must use|must support|must work in|only use|no database|budget(?: of| is|:)?\s*[$£€]?\s*\d+|under\s+[$£€]?\s*\d+|responsive|wcag|accessibility|react|wordpress|ios|android)\b[^.!?\n]{0,100}/i);
  if (constraint) {
    const evidence = constraint[0].trim();
    points.push(makePoint('Constraint', 'Stated constraint', 'Confirmed', evidence, evidence));
    setDecision('constraints', 'Confirmed', evidence, evidence, 'Copied from the request.');
  }

  const dates = [...source.matchAll(DATE_PATTERN)].filter((match) => {
    const context = source.slice(Math.max(0, match.index - 45), Math.min(source.length, match.index + match[0].length + 45));
    return /\b(deadline|launch|deliver|due|by|before|target|go live)\b/i.test(context);
  });
  if (dates.length) {
    const evidenceList = [...new Set(dates.map((match) => match[0]))];
    const evidence = evidenceList.length === 1 ? source.slice(dates[0].index, dates[0].index + dates[0][0].length) : evidenceList.map((date) => {
      const at = source.indexOf(date);
      const start = Math.max(0, source.lastIndexOf('.', at) + 1);
      const endCandidates = ['.', '!', '?', '\n'].map((mark) => source.indexOf(mark, at)).filter((index) => index >= 0);
      const end = endCandidates.length ? Math.min(...endCandidates) : source.length;
      return source.slice(start, end).trim();
    });
    if (evidenceList.length === 1) {
      const exactDate = dates[0][0];
      points.push(makePoint('Date', 'Stated date', 'Confirmed', exactDate, exactDate));
      setDecision('deadline', 'Confirmed', exactDate, exactDate, 'Copied from the request.');
    } else {
      points.push(makePoint('Date', 'Conflicting date candidates', 'Unclear', null, evidence, 'Several date candidates appear near deadline language.'));
      decisions.deadline = { key: 'deadline', label: FIELD_LABELS.get('deadline'), status: 'Unclear', value: null, evidence, note: 'Several date candidates appear near deadline language.' };
    }
  }

  let relativeDate;
  RELATIVE_DATE_PATTERN.lastIndex = 0;
  while ((relativeDate = RELATIVE_DATE_PATTERN.exec(source)) !== null) {
    const start = Math.max(0, source.lastIndexOf('.', relativeDate.index) + 1);
    const endCandidates = ['.', '!', '?', '\n'].map((mark) => source.indexOf(mark, relativeDate.index)).filter((index) => index >= 0);
    const end = endCandidates.length ? Math.min(...endCandidates) : source.length;
    const evidence = source.slice(start, end).trim();
    points.push(makePoint('Date', 'Relative deadline needs an anchor date', 'Unclear', null, evidence, 'Relative timing does not establish a calendar date until the start date is known.'));
    if (decisions.deadline.status !== 'Confirmed') {
      decisions.deadline = { key: 'deadline', label: FIELD_LABELS.get('deadline'), status: 'Unclear', value: null, evidence: [evidence], note: 'Relative timing needs an agreed reference date.' };
    }
  }

  let vague;
  VAGUE_TERMS.lastIndex = 0;
  while ((vague = VAGUE_TERMS.exec(source)) !== null) {
    const quote = vague[0];
    points.push(makePoint('Constraint', `Vague wording: ${quote}`, 'Unclear', null, quote, 'Ask for a measurable meaning or concrete example.'));
    if (/quickly|asap|soon/i.test(quote) && decisions.deadline.status === 'Missing') {
      setDecision('deadline', 'Unclear', null, quote, 'The timing word does not give a date or milestone.');
    }
  }

  return {
    points: points.map((point, index) => ({ ...point, id: `local-${index + 1}` })),
    decisions: Object.values(decisions),
  };
}
