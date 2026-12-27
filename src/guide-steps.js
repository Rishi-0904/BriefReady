export const GUIDE_STEPS = {
  review: [
    { id: 'request', title: 'Add a client request', text: 'Paste the client’s wording into the request field. Give the project a name so you can find it later.', action: 'request', actionLabel: 'Go to request', sample: true },
    { id: 'review', title: 'Run the review', text: 'Select Review this request. BriefReady checks the request and shows confirmed, unclear and missing details. AI mode sends the request to the configured provider.', action: 'review', actionLabel: 'Go to review button' },
    { id: 'evidence', title: 'Check the evidence and draft', text: 'Open the quoted phrases to compare them with the original message. Edit the brief fields where needed, then mark this step reviewed.', action: 'results', actionLabel: 'Inspect the results', confirm: true },
    { id: 'email', title: 'Prepare follow-up questions', text: 'Edit the questions for anything still unclear. Draft a clarification email and review it before opening your mail app. Skip the email if no questions remain.', action: 'email', actionLabel: 'Go to email drafting' },
    { id: 'approval', title: 'Collect a client decision', text: 'Prepare a downloadable review here, or use the Google Sheets dashboard for a hosted Google Form. Record the decision against the correct revision.', action: 'approval', actionLabel: 'Go to approvals', optional: true, confirm: true },
  ],
  setup: [
    { id: 'deployment', title: 'Check the deployment', text: 'Open the health endpoint. For connected AI reviews, mode should be ai and analysisEnabled and reviewJobs should be true. If they differ, ask the project owner to check the deployment setup. Google Apps Script needs the public deployment.', action: 'health', actionLabel: 'Open health status', confirm: true },
    { id: 'script', title: 'Install the Google Sheets dashboard', text: 'Open your Google Sheet, choose Extensions → Apps Script, and copy the four files from integrations/gmail into the same script project. Save and reload the Sheet.', action: 'guideDocs', actionLabel: 'View file checklist', confirm: true },
    { id: 'handoff', title: 'Connect a project', text: 'Review a project in BriefReady. Prepare its automation handoff and paste it into the Sheets dashboard. Add it for hosted reviews or link a Gmail thread for reply processing.', action: 'handoff', actionLabel: 'Go to project handoff', confirm: true },
    { id: 'gmail', title: 'Try Gmail reply processing', text: 'In the Sheets dashboard, select the last message already included in the project and link its thread. Send a test reply from another account, then check the dashboard and Gmail drafts.', action: 'handoff', actionLabel: 'Find the handoff', optional: true, confirm: true },
    { id: 'form', title: 'Try a hosted approval', text: 'Choose Prepare hosted client review in the Sheets dashboard. Review and publish the Google Form, share its link with the intended client, and check the recorded response after sync.', action: 'handoff', actionLabel: 'Find the handoff', optional: true, confirm: true },
    { id: 'sync', title: 'Connect the web dashboard file', text: 'Make the project JSON available through Google Drive for desktop. Choose it in Live project file sync. Updates appear while this page is open in a supported desktop browser.', action: 'sync', actionLabel: 'Go to file sync', optional: true, confirm: true },
  ],
};

export function guideStepComplete(step, context, acknowledgements) {
  if (['evidence', 'approval'].includes(step.id) && !context.hasReview) return false;
  if (step.confirm || step.optional) return Boolean(acknowledgements[step.id]);
  if (step.id === 'request') return Boolean(context.request?.trim());
  if (step.id === 'review') return Boolean(context.hasReview);
  if (step.id === 'email') return Boolean(context.hasReview && (!context.questionCount || context.hasEmail));
  return false;
}

export const GUIDE_STORAGE_KEY = 'briefready.guide.v1';
export function loadGuideProgress(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage?.getItem(GUIDE_STORAGE_KEY) || 'null');
    return saved && typeof saved === 'object' ? saved : {};
  } catch { return {}; }
}
export function saveGuideProgress(progress, storage = globalThis.localStorage) {
  try { storage?.setItem(GUIDE_STORAGE_KEY, JSON.stringify(progress)); } catch {}
}
