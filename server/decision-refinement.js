const sentenceParts = (source) => (source.match(/[^.!?\n]+(?:[.!?]+|$)|[^\n]+/g) || []).map((s) => s.trim()).filter(Boolean);
const has = (pattern, text) => pattern.test(text);
const dateTopic = /\b(?:launch|deadline|date|window|timeline|schedule|release)\b/i;
const undecided = /\b(?:not (?:yet )?(?:been )?(?:set|decided|chosen|agreed|approved|supplied|confirmed)|(?:still |remains? )?(?:undecided|unconfirmed)|no .{0,35}(?:set|chosen|agreed|approved)|to be (?:decided|confirmed|agreed))\b/i;
const supply = /\b(?:provide|provides|provided|supply|supplies|supplied|write|writes|create|creates|owns?|responsible for|deliver|supply|send)\b/i;
const content = /\b(?:copy|content|logo|branding|photos?|images?|assets?|artwork|text|descriptions?|screenshots?|narration|article export)\b/i;
const acceptance = /\b(?:acceptance|criteria|completion|done means|definition of done|final approval|validate that|verify that|test that|passes? (?:the|a) test)\b/i;
const constraints = /\b(?:budget|cost|price|under|at most|maximum|minimum|limit|only|must (?:use|remain|stay)|platform|restricted|within|rounds?|read.only|Shopify|support .{0,30}or newer|keep the existing|do not include)\b|\$\s*\d/i;

function changed(decision, status, evidence, note) {
  return { ...decision, status, value: null, evidence: [...new Set(evidence)], note };
}
export function refineDecisionFields(source, decisions) {
  const sentences = sentenceParts(source);
  const exact = (s) => source.includes(s);
  return decisions.map((decision) => {
    if (decision.key === 'deadline') {
      const open = sentences.filter((s) => dateTopic.test(s) && undecided.test(s) && exact(s));
      if (open.length && !/\b(?:correction|instead|revised|changed to|now approved)\b/i.test(source)) {
        return changed(decision, 'Unclear', open, 'The timing is explicitly undecided.');
      }
      if (/\b(?:neither|both|conflict|different|another|tracker)\b/i.test(source) &&
          /\b(?:neither .{0,35}approved|not approved|conflict|different dates)\b/i.test(source)) {
        const dateValue = /\b(?:(?:\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December))|(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2})|(?:\d{4}-\d{2}-\d{2}))\b/i;
        const conflicting = sentences.filter((s) => dateValue.test(s) && exact(s));
        if (conflicting.length >= 2 || (conflicting.length && /\b(?:neither|not approved)\b/i.test(source))) {
          return changed(decision, 'Unclear', conflicting, 'The request contains unapproved or conflicting dates.');
        }
      }
    }
    if (decision.key === 'content' && decision.status === 'Confirmed') {
      const evidence = decision.evidence.join(' ');
      if (!content.test(evidence) || !supply.test(evidence)) {
        const related = sentences.filter((s) => content.test(s) && /\b(?:client|designer|team|approve|review)\b/i.test(s));
        return changed(decision, related.length ? 'Unclear' : 'Missing', related, 'Asset ownership was not explicitly stated.');
      }
    }
    if (decision.key === 'acceptance' && decision.status === 'Confirmed') {
      const evidence = decision.evidence.join(' ');
      if (undecided.test(evidence)) return changed(decision, 'Unclear', decision.evidence, 'Acceptance is not agreed.');
      if (!acceptance.test(evidence)) return changed(decision, 'Missing', [], 'A review or approval task alone does not establish acceptance criteria.');
    }
    if (decision.key === 'constraints' && decision.status === 'Confirmed' && !constraints.test(decision.evidence.join(' '))) {
      return changed(decision, 'Missing', [], 'No explicit project constraint was found in the cited phrase.');
    }
    return decision;
  });
}
