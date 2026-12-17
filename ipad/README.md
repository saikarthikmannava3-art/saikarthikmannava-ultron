# Ultron for Safari

From the repository root, run `python3 -m http.server 3000 --directory ipad` behind an authenticated HTTPS preview. Open the preview in Safari and choose Share → Add to Home Screen.

This standalone client uses Ultron’s avatar and adapts its assistant persona. It runs without the desktop Python processes. Use Help for local commands. Notes use browser storage. New chat clears the current conversation but keeps notes. Use keyboard dictation for voice input and Read aloud for speech playback.

For AI chat, tap Connect AI and enter your own Gemini API key and an available text model. Send your message after applying settings. The browser sends the key and recent AI conversation directly to Google. Reload or disconnect to forget the key. Do not commit secrets.

The desktop dashboard, system controls and wake word require the separate desktop application.
