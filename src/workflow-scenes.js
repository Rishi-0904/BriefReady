export const workflowScenes = [
  {
    id: 'request', category: 'Review', title: 'Request review', headline: 'Turn a request into a clear brief.',
    description: 'Bring the client’s words into focus. Separate confirmed requirements from the details that still need a question.',
    label: '01 / REQUEST REVIEW', action: 'Review a request', target: '#workspace',
  },
  {
    id: 'evidence', category: 'Review', title: 'Source evidence', headline: 'Trace every detail to its source.',
    description: 'Check the original wording beside each interpretation and keep uncertain requirements open for clarification.',
    label: '02 / SOURCE EVIDENCE', action: 'Explore the guide', target: '#guide',
  },
  {
    id: 'replies', category: 'Replies', title: 'Client replies', headline: 'Bring replies into the brief.',
    description: 'Review new client messages against the existing scope, spot conflicts and decide which changes to accept.',
    label: '03 / CLIENT REPLIES', action: 'Explore the guide', target: '#guide',
  },
  {
    id: 'approval', category: 'Approval', title: 'Client approval', headline: 'Keep approval tied to a revision.',
    description: 'Prepare a controlled client review and track the decision alongside the brief revision it refers to.',
    label: '04 / CLIENT APPROVAL', action: 'Explore the guide', target: '#guide',
  },
];

export function filterWorkflowScenes(category) {
  return category === 'All' ? workflowScenes : workflowScenes.filter((scene) => scene.category === category);
}

export const SLIDE_DURATION_MS = 7000;

export function nextWorkflowIndex(current, direction = 1) {
  return (current + direction + workflowScenes.length) % workflowScenes.length;
}
