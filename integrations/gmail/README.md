# Gmail automation

The Google Sheets dashboard links one BriefReady project to one selected Gmail thread. A Google Apps Script trigger checks linked threads every five minutes, even when the dashboard is closed. New messages from addresses other than the Google account and its aliases are submitted to the deployed BriefReady review job. The script retrieves the result, reconciles the brief and preserves the original messages and revisions. It can create a Gmail reply draft when questions remain. A person reviews and sends the draft in Gmail.

The dashboard shows the current brief, source evidence, proposed changes, questions, the next draft, revision comparisons and recorded client decisions. Owners can accept or reject changes, ask for clarification, pause processing or retry a blocked review. The dashboard can prepare a hosted Google Form for a specific revision and record its first valid response. It does not infer an approval from email text.

## Setup

1. Deploy the current BriefReady application with its Adaption and Upstash settings already configured. Open its `/api/health` endpoint and confirm `mode` is `ai`, `analysisEnabled` is `true` and `reviewJobs` is `true`. Google Apps Script needs the public HTTPS deployment origin. A local address is not reachable from Google.
2. Open the Google Sheet used for the pilot and choose **Extensions → Apps Script**. Keep a copy of any custom changes you made to the pilot before replacing its files.
3. Replace the script named **Code** with `Code.gs`. Add script files named **Automation** and **ProjectCore** and paste the contents of `Automation.gs` and `ProjectCore.gs` respectively. Add or replace the HTML file named **Sidebar** with `Sidebar.html`. These four files belong to the same script project.
4. Save and reload the Sheet. Choose **BriefReady → Open automation dashboard**. When Google asks, review the permissions needed for Gmail, Forms, Drive, Sheets, scheduled triggers and external requests. Run it from the Google account that owns the intended Gmail threads and forms.
5. In the deployed BriefReady web app, open the reviewed project and choose **Prepare automation handoff**. Paste the JSON into **Project handoff** in the dashboard. The HTTPS origin is filled automatically when the handoff comes from the deployed app. Confirm it points to your deployment.
6. For a new conversation, enter the client address and choose **Create initial Gmail draft**. Review and send it in Gmail. For an existing conversation, skip this step. In the dashboard's Gmail search, find the conversation and select the last message already included in the project. This is the starting point for future replies. Choose whether to create Gmail drafts, then select **Link selected message and start sync**. Linking creates the scheduled trigger if needed.
7. Send a test reply from a different Gmail account to that thread. Wait for the scheduled checks or use **Sync now**. A review can take more than one check. Open the connected project to inspect the updated brief and proposed changes. If enabled, the follow-up appears in Gmail Drafts for review.

## Hosted client reviews

1. Paste the project handoff and select **Add project for hosted reviews** if you do not need Gmail monitoring. An existing linked project can also be used.
2. Select the project and choose **Prepare hosted client review**. The dashboard creates an unpublished Google Form containing the current brief and records the exact revision.
3. Open the form editor, review the content and publish it in Google Forms. Google manages responder access. Review the available access options before sharing the client link, especially for confidential briefs. The link itself does not verify a client's identity.
4. Share the client review link. The client submits a name, decision and optional comments in the form. The scheduled sync records the first valid response against the original revision. Use **Sync now** to check sooner. Later revisions need a new review.
5. The dashboard and the web app's approval history show the recorded decision. Invalid responses or unavailable forms are marked for review. Forms remain in your Google Drive.

## Live web dashboard sync

For automatic updates in the web app, make the BriefReady project file available locally through Google Drive for desktop. In the web workspace, expand **Live project file sync** and choose that project file. New files are named `BriefReady - <project>.json` in Drive. Existing files may have no extension and can still be selected.

The web app checks the selected file every 30 seconds while the page is open. Desktop Chrome or Edge with local file picker support is required. The browser may ask you to reconnect after a restart. Sync is one way from Drive to the browser. If both copies changed, sync pauses for your decision and leaves the browser copy untouched. Changes made in the web app do not write back to Drive. The manual snapshot import remains available.

## Operation and limits

- The selected thread is the unit of monitoring. Other incoming mail is not scanned. In a group thread, any non-account sender can be treated as a client reply.
- The project snapshot is stored as a file in the Google account's Drive. Script properties hold the thread link, processing cursor and job reference. Message text is sent to the configured BriefReady deployment and its AI provider for review. Only link conversations you have permission to process.
- Each reply is processed in order. Job references are reused when a connection fails. Repeated failures pause the project after six checks. Failed or expired jobs require an explicit retry, which can incur another AI review charge. Google execution quotas, deployment limits and AI rate limits can delay processing.
- A draft is never sent by the script. Check Gmail Drafts before creating another draft if the dashboard reports an uncertain draft state. Pausing a project stops processing it, and resuming re-enables scheduled checks.
- The Google Sheets dashboard updates automatically. The web app keeps projects in browser storage and can watch one locally synced Drive file. Without file sync, use **Copy latest snapshot** and **Import a Gmail automation snapshot**. Web edits do not automatically flow back to the linked Drive copy.
- Hosted form responses are recorded automatically after a sync. A client's typed name is not independently verified. Manual decision recording and downloadable reviews remain available.
- The Google account that creates the trigger runs it. To stop all scheduled processing, pause the linked projects and remove the `syncBriefReadyProjects` trigger in Apps Script.

## Development

The shared project logic lives in `automation-core.js` and `src/project-state.js`. Run `npm run build:gmail-core` after changing either file or their imports, then copy the regenerated `ProjectCore.gs` into Apps Script. Run `npm test` for the local and simulated integration tests. The simulator does not exercise a live Google account or the deployed AI service. A separate deployment check is described in `docs/ROUND3.md`.
