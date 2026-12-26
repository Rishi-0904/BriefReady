function onOpen() {
  SpreadsheetApp.getUi().createMenu('BriefReady')
    .addItem('Open Gmail pilot', 'showBriefReady')
    .addItem('Open automation dashboard', 'openAutomationDashboard').addToUi();
}

function showBriefReady() {
  SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutputFromFile('Sidebar').setTitle('BriefReady Gmail pilot'));
}

function findBriefReadyThreads(query) {
  query = String(query || '').trim().slice(0, 300);
  if (!query) return [];
  return GmailApp.search(query, 0, 10).map(function(thread) {
    return {
      id: thread.getId(),
      subject: thread.getFirstMessageSubject(),
      messages: thread.getMessages().slice(-10).map(function(message) {
        return { id: message.getId(), from: message.getFrom(), date: message.getDate().toISOString() };
      })
    };
  });
}

function readBriefReadyMessage(messageId) {
  var message = GmailApp.getMessageById(String(messageId));
  if (!message) throw new Error('Message not found.');
  return { subject: message.getSubject(), from: message.getFrom(), body: message.getPlainBody().slice(0, 12000) };
}

function createBriefReadyDraft(input) {
  if (!input || input.version !== 1 || typeof input.body !== 'string' || !input.body.trim() ||
      input.body.length > 20000 || typeof input.subject !== 'string' || input.subject.length > 250) {
    throw new Error('Paste a valid BriefReady draft handoff.');
  }
  if (input.messageId) {
    var message = GmailApp.getMessageById(String(input.messageId));
    if (!message) throw new Error('Selected message not found.');
    message.createDraftReply(input.body);
  } else {
    var recipient = String(input.recipient || '').trim();
    if (!recipient || recipient.length > 320) throw new Error('Enter the recipient for the new draft.');
    GmailApp.createDraft(recipient, input.subject, input.body);
  }
  return 'Draft created in Gmail. Review it and send it there when ready.';
}

function checkBriefReadyThread(threadId, lastMessageId) {
  var thread = GmailApp.getThreadById(String(threadId));
  if (!thread) throw new Error('Thread not found.');
  var messages = thread.getMessages();
  var last = messages[messages.length - 1];
  if (!last || last.getId() === String(lastMessageId)) return null;
  return { id: last.getId(), from: last.getFrom(), subject: last.getSubject(), body: last.getPlainBody().slice(0, 12000) };
}
