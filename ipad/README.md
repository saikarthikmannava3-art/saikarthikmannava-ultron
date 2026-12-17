# Ultron for Safari

Deploy this directory as a Vercel project with the Other preset, Vercel OIDC enabled and a random ULTRON_ACCESS secret set for production. Open the production URL in Safari and choose Share → Add to Home Screen.

Tap Unlock chat and enter the private access code. A secure HTTP-only cookie remembers the browser for 30 days. Lock chat clears this browser’s cookie and conversation. Rotate ULTRON_ACCESS and redeploy to revoke all current sessions on the production domain.

The server sends the message and up to 12 recent messages to OpenAI GPT-4.1 mini through Vercel AI Gateway. Usage counts against Vercel credits. ChatGPT subscriptions and chat history are separate.

Use Help for local commands. Notes use browser storage. Use keyboard dictation for voice input and Read aloud for playback. Desktop automation requires the separate desktop application.
