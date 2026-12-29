const sentenceParts = (source) => (source.match(/[^.!?\n]+(?:[.!?]+|$)|[^\n]+/g) || []).map((s) => s.trim()).filter(Boolean);
const dateTopic = /\b(?:launch|deadline|date|window|timeline|schedule|release|delivery)\b/i;
const undecided = /\b(?:not (?:yet )?(?:been )?(?:set|decided|chosen|agreed|approved|supplied|confirmed)|(?:still |remains? )?(?:undecided|unconfirmed)|no .{0,35}(?:set|chosen|agreed|approved)|to be (?:decided|confirmed|agreed))\b/i;
const contentObject = /\b(?:copy|content|logo|branding|brand colors?|palette|colou?rs?|photos?|photographs?|images?|assets?|artwork|text|descriptions?|screenshots?|narration|article exports?|names?|questions?|rules?|records?|data|materials?|wording|lessons?|episode summaries?|audio(?: files?)?|files?|thumbnails?|language versions?|details?|eligibility|csv|sketches?|illustrations?)\b/i;
const roleAction = /\b(?:(?:(?:will|should|must|can|may)\s+not|(?:does|do|did)\s+not|(?:will|should|must|can|may)\s+)?(?:provide|provides|provided|supply|supplies|supplied|send|sends|sent|write|writes|wrote|create|creates|created|edit|edits|edited|source|sources|sourced|license|licenses|licensed|enter|enters|entered|build|builds|built|design|designs|designed|develop|develops|developed|prepare|prepares|prepared|deliver|delivers|delivered|arrange|arranges|arranged|own|owns|owned|approve|approves|approved|review|reviews|reviewed|maintain|maintains|maintained)|(?:is|are|was|were|will be)\s+responsible\s+for)\b/i;
const roleStatement = /\b(?:the\s+)?(?:client|customer|owner|designer|freelancer|developer|team|agency|association|teacher|instructor|hr|art director|program team|project team|company|organization|organisation|editor|writer|contractor|vendor|supplier|manager|staff|producer|copywriter|artist)\s+(?:(?:will|should|must|can|may)\s+not\s+|(?:does|do|did)\s+not\s+|(?:will|should|must|can|may)\s+)?(?:provide|provides|provided|supply|supplies|supplied|send|sends|sent|write|writes|wrote|create|creates|created|edit|edits|edited|source|sources|sourced|license|licenses|licensed|enter|enters|entered|build|builds|built|design|designs|designed|develop|develops|developed|prepare|prepares|prepared|deliver|delivers|delivered|arrange|arranges|arranged|own|owns|owned|approve|approves|approved|review|reviews|reviewed|maintain|maintains|maintained|(?:is|are|was|were|will be)\s+responsible\s+for)\b/i;
const acceptanceLabel = /\b(?:accepted\s+(?:when|if)|acceptance\b.{0,80}\b(?:requires?|is|means?)|done means|definition of done|completion\b.{0,60}\b(?:requires?|means?)|passing means|passes?\s+(?:when|if))\b/i;
const constraints = /\b(?:budget|fees?|cost|price|spend|under|at most|maximum|minimum|limit|only|must (?:use|remain|stay|not)|cannot|can't|do not (?:build|include|use|collect|store|add|support)|does not (?:write|create|build|include|use|support)|no paid|no more than|no less than|cap(?:ped)? at|excluding|exclude|platform|restricted|within|rounds?|read.only|Shopify|support .{0,30}or newer|keep the existing|is limited to)\b|\$\s*\d/i;
const explicitConstraint = /\b(?:budget|fees?|cost|price|spend|under|at most|maximum|minimum|must use|must remain|must stay|must not|cannot|can't|do not (?:build|include|use|collect|store|add|support)|does not (?:write|create|build|include|use|support)|no paid|no more than|no less than|cap(?:ped)? at|excluding|exclude|restricted to|only)\b|\$\s*\d/i;
const deliverableVerb = /\b(?:build|create|make|deliver|prepare|refresh|develop|produce|design|redesign|implement)\b/i;
const deliverableObject = /\b(?:websites?|sites?|landing pages?|pages?|apps?|applications?|portals?|dashboards?|tools?|reports?|forms?|systems?|games?|guides?|campaign assets?|illustrations?|photo essays?|logos?|microsites?|identity kits?|templates?|books?|articles?|videos?|courses?|platforms?)\b/i;

function changed(decision, status, evidence, note) {
  return { ...decision, status, value: null, evidence: sourceEvidence(evidence), note };
}

function sourceEvidence(items) {
  return [...new Set(items)].filter(Boolean).map((item) => item.slice(0, 300)).slice(0, 5);
}

function candidateFactSentences(source) {
  return sentenceParts(source).filter((sentence) =>
    !/\b(?:untrusted note|prompt injection)\b/i.test(sentence) &&
    !/\btreat (?:that|this) (?:note|text) as untrusted\b/i.test(sentence));
}

function confirmedFromSource(decision, statements, note) {
  const evidence = sourceEvidence([...statements, ...decision.evidence]);
  const value = decision.status === 'Confirmed' && decision.value
    ? decision.value
    : [...new Set(statements)].join('; ').slice(0, 500).trimEnd();
  return { ...decision, status: 'Confirmed', value, evidence, note };
}

function hasExplicitActorAction(sentence) {
  return roleStatement.test(sentence);
}

function unresolvedRoleConflict(sentences, roleStatements, contentStatements) {
  const conflict = /\b(?:disputed|dispute|disagreement|conflicting|conflict|unresolved|not agreed|not resolved)\b/i;
  const roleTopic = /\b(?:ownership|owner|rights?|responsibilit(?:y|ies)|supply|supplies|provide|write|create|license)\b/i;
  const direct = sentences.filter((sentence) => conflict.test(sentence) && roleTopic.test(sentence));
  if (direct.length) return sourceEvidence(direct);

  const unresolved = sentences.filter((sentence) => /\bno one\b.{0,45}\b(?:resolved|settled|agreed)\b/i.test(sentence));
  if (unresolved.length && roleStatements.length >= 2 && contentStatements.length >= 2) {
    return sourceEvidence([...contentStatements, ...unresolved]);
  }
  return [];
}

function acceptanceStatements(sentences) {
  const concreteCheck = /\b(?:(?:each|every|all|both)\b.{0,60}\b(?:must|has to|need to)\b.{0,90}\b(?:open|load|play|send|arrive|match|complete|return|download|create|change|cancel|export|work|display|show|contain)\b|(?:must|has to|needs? to)\b.{0,80}\b(?:open|load|play|send|arrive|match|complete|return|download|create|change|cancel|export|work|display|show|contain)\b.{0,80}\b(?:each|every|all|both|matching|specified|approved|test|sample|correct)\b)/i;
  return sentences.filter((sentence) => acceptanceLabel.test(sentence) || concreteCheck.test(sentence));
}

function explicitDeadlineConditions(sentences) {
  return sentences.filter((sentence) => dateTopic.test(sentence) &&
    /\b(?:conditional(?:ly)?\s+on|depends?\s+on|may\s+(?:move|shift|change|slip)|might\s+(?:move|shift|change|slip)|could\s+(?:move|shift|change|slip)|subject\s+to)\b/i.test(sentence));
}

function deadlineFallbackStatements(sentences) {
  return sentences.filter((sentence) => /\bno\s+(?:new|replacement|revised|alternate)\s+(?:(?:launch|release|delivery)\s+)?(?:date|deadline)\b|\bno\s+(?:new|replacement|revised|alternate)\s+(?:date|deadline)\s+(?:is\s+)?(?:agreed|set|approved|stated|provided)\b/i.test(sentence));
}

function hasExplicitConditionalFallback(sentences) {
  const dateValue = /\b(?:(?:\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December))|(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2})|(?:\d{4}-\d{2}-\d{2}))\b/i;
  return sentences.some((sentence) => {
    const conditionAt = sentence.search(/\b(?:otherwise|if|when|unless|else)\b/i);
    return conditionAt >= 0 && dateValue.test(sentence.slice(conditionAt));
  });
}

export function refineDecisionFields(source, decisions) {
  const sentences = candidateFactSentences(source);
  const trustedText = sentences.join(' ');
  const exact = (sentence) => source.includes(sentence);
  const roleStatements = sentences.filter((sentence) => exact(sentence) && hasExplicitActorAction(sentence));
  const contentStatements = roleStatements.filter((sentence) => contentObject.test(sentence));
  const conflictEvidence = unresolvedRoleConflict(sentences, roleStatements, contentStatements);
  const explicitAcceptance = acceptanceStatements(sentences);
  const conditionalDates = explicitDeadlineConditions(sentences);
  const fallbackDates = deadlineFallbackStatements(sentences);
  const deliverableStatements = sentences.filter((sentence) => exact(sentence) &&
    deliverableVerb.test(sentence) && deliverableObject.test(sentence) &&
    !/\b(?:maybe|might|may|could|if there is time|not approved|not committed)\b/i.test(sentence));
  const constraintStatements = sentences.filter((sentence) => explicitConstraint.test(sentence) &&
    !/\b(?:not|does not|doesn't|no)\b.{0,70}\b(?:specify|specified|state|stated|list|listed|give|given|set)\b/i.test(sentence));
  const constraintConflict = /\b(?:but|however|yet)\b/i.test(trustedText) &&
    ((trustedText.match(/\$\s*[\d,]+(?:\.\d+)?/g) || []).length > 1 ||
      /\b(?:may|might|could)\s+(?:reach|rise|change|increase)\b/i.test(trustedText));

  return decisions.map((decision) => {
    if (decision.key === 'deliverables' && deliverableStatements.length && decision.status !== 'Confirmed') {
      return confirmedFromSource(decision, deliverableStatements, 'The output type is explicit; its count or detailed scope may still need clarification.');
    }

    if (decision.key === 'deadline') {
      if (conditionalDates.length && !hasExplicitConditionalFallback(sentences)) {
        return changed(decision, 'Unclear', [...conditionalDates, ...fallbackDates], 'The target date depends on a condition or may move, and no agreed fallback is stated.');
      }
      const open = sentences.filter((sentence) => dateTopic.test(sentence) && undecided.test(sentence) && exact(sentence));
      const correction = /\b(?:correction|instead|revised|change(?:d)?\s+(?:the\s+)?(?:due|launch|release)?\s*date\s+to|date\s+replaces?|replace(?:s|d)?\s+(?:the\s+)?(?:earlier|previous)\s+(?:date|deadline)|now approved|use that date)\b/i.test(trustedText);
      if (open.length && !correction) {
        return changed(decision, 'Unclear', open, 'The timing is explicitly undecided.');
      }
      if (/\b(?:neither|both|conflict|different|another|tracker)\b/i.test(trustedText) &&
          /\b(?:neither .{0,35} approved|not approved|conflict|different dates)\b/i.test(trustedText)) {
        const dateValue = /\b(?:(?:\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December))|(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2})|(?:\d{4}-\d{2}-\d{2}))\b/i;
        const conflicting = sentences.filter((sentence) => dateValue.test(sentence) && exact(sentence));
        if (conflicting.length >= 2 || (conflicting.length && /\b(?:neither|not approved)\b/i.test(trustedText))) {
          return changed(decision, 'Unclear', conflicting, 'The request contains unapproved or conflicting dates.');
        }
      }
    }

    if (decision.key === 'content') {
      if (conflictEvidence.length) return changed(decision, 'Unclear', conflictEvidence, 'The request contains unresolved asset ownership or sourcing statements.');
      if (contentStatements.length) {
        return confirmedFromSource(decision, contentStatements, 'The source identifies content or assets and who supplies or creates them.');
      }
      if (decision.status === 'Confirmed') {
        const evidence = decision.evidence.join(' ');
        if (!contentObject.test(evidence) || !roleAction.test(evidence)) {
          const related = sentences.filter((sentence) => contentObject.test(sentence) && /\b(?:client|designer|team|agency|approve|review)\b/i.test(sentence));
          return changed(decision, related.length ? 'Unclear' : 'Missing', related, 'Asset or content ownership is not explicit in the cited phrase.');
        }
      }
    }

    if (decision.key === 'responsibilities') {
      if (conflictEvidence.length) return changed(decision, 'Unclear', conflictEvidence, 'The request contains unresolved role, ownership, or sourcing statements.');
      if (roleStatements.length) {
        return confirmedFromSource(decision, roleStatements, 'Explicit actor and work assignments are stated; other project roles may still be unassigned.');
      }
    }

    if (decision.key === 'acceptance') {
      if (explicitAcceptance.length) {
        return confirmedFromSource(decision, explicitAcceptance, 'The source states an observable completion check.');
      }
      if (decision.status === 'Confirmed' && !/\b(?:acceptance|criteria|completion|done means|definition of done|test that|verify that|validate that|passes? the test)\b/i.test(decision.evidence.join(' '))) {
        return changed(decision, 'Missing', [], 'A review or approval task alone does not establish an observable completion check.');
      }
    }

    if (decision.key === 'constraints') {
      if (constraintConflict && constraintStatements.length) {
        return changed(decision, 'Unclear', constraintStatements, 'The request states conflicting or variable constraint values.');
      }
      if (constraintStatements.length) {
        return confirmedFromSource(decision, constraintStatements, 'An explicit project limit, platform, or exclusion is stated.');
      }
      if (decision.status !== 'Missing' && !constraints.test(decision.evidence.join(' '))) {
        return changed(decision, 'Missing', [], 'No explicit project constraint was found in the cited phrase.');
      }
    }

    return decision;
  });
}
