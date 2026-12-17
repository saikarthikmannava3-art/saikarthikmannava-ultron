# Ultron for iPad

Open https://saikarthikmannava-ultron.vercel.app in Safari. Unlock chat with the private access code. For a home screen icon, choose Share → Add to Home Screen.

## Voice

Tap Talk for a spoken conversation or Double clap to arm the microphone. Grant microphone permission and keep the app visible. Two sharp sounds 180–850 ms apart start voice mode. This acoustic heuristic can miss claps or activate on other noises. Speak after “Listening” appears. A one-second pause sends the recording for transcription. Each turn has a 25-second limit. Tap Stop to release the microphone. The microphone also stops on page hide or after ten seconds without speech. A request already sent may finish after Stop.

Ultron uses OpenAI GPT-4o mini Transcribe, GPT-4.1 mini and TTS-1 with the synthetic Alloy voice through Vercel AI Gateway. Calls consume Vercel credits. Voice mode takes turns and does not support interrupting speech by talking over it. Read aloud uses device speech for local commands.

## Read-only Gmail

1. Open https://console.cloud.google.com/apis/library/gmail.googleapis.com and enable Gmail API in your Google Cloud project.
2. Configure Google Auth Platform branding and audience. For an external app in testing, add your Gmail account as a test user. Under Data Access add only https://www.googleapis.com/auth/gmail.readonly.
3. In https://console.cloud.google.com/auth/clients create a Web application OAuth client. Add exactly this authorized redirect URI to match lib/mail.js

       https://saikarthikmannava-ultron.vercel.app/api/google

4. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET for Production in https://vercel.com/marvels4/saikarthikmannava-ultron/settings/environment-variables. Mark the secret sensitive. Redeploy production. Keep credentials out of chat and source control.
5. In Safari, unlock Ultron, tap Gmail → Connect Gmail and approve read access. Google may require reconnection after seven days in testing. Use the same browser for sign-in and chat.

Try “Summarize unread work emails from this week” or enter a Gmail search such as `from:example.com newer_than:7d` in Gmail. Next emails loads another batch. The agent reviews up to eight messages per request, using up to 5,000 characters per plain text body or a snippet for HTML-only mail. No attachments, background synchronization or mailbox writes. Messages matching a request are sent via Vercel to OpenAI. Verify important details in Gmail.

Disconnect removes the encrypted refresh cookie in this browser. Revoke Google permission at https://myaccount.google.com/connections to end all access. Lock chat clears the session, leaving Gmail linked to the browser. For a shared device, disconnect Gmail and forget memory before locking.

## Memory and deployment

Memory is opt-in. It saves up to 12 messages including email summaries and user preferences in AES-GCM encrypted browser storage. Unlocking retrieves the key. Recent turns and preferences accompany chat requests. Forget all clears this stored history and preferences. Notes are separate unencrypted browser storage. Use “clear notes” to remove them.

Deploy only this directory as a Vercel Other project with OIDC enabled, AI Gateway credits and a random production ULTRON_ACCESS secret. Rotating this secret invalidates existing sessions, encrypted Gmail cookies and saved memory. Browser sessions last up to 30 days. Run `node --test test/mail.test.js` to check the OAuth and Gmail logic with test records.
