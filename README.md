# GPT Realtime Lab

A small local browser app for comparing live voice agents across:

- OpenAI Realtime voice agents
- OpenAI Realtime Translate
- xAI Grok Voice
- ElevenLabs Conversational AI

It is designed as a hands-on playground: all useful session settings are exposed as normal UI controls, the exact provider payload is previewed, and the browser only receives short-lived session credentials minted by the local server.

## Features

- Three clean provider tabs: `OpenAI`, `Grok`, and `ElevenLabs`.
- OpenAI tab includes both voice-agent mode and translation mode.
- OpenAI Realtime WebRTC calls against `/v1/realtime/calls`.
- OpenAI translation WebRTC calls against `/v1/realtime/translations`.
- xAI Grok Voice WebSocket comparison with `grok-voice-think-fast-1.0` and `grok-voice-fast-1.0`.
- ElevenLabs Conversational AI comparison with agent creation, signed WebSocket URLs, live ASR, voice selection, TTS model selection, LLM selection, language, first message, and prompt controls.
- Shared cold-call roleplay prompt for Staria Technologies pitching autonomous solar lighting to the Castelldefels town square renovation project.
- Event and transcript log for debugging provider responses.
- Local-only API key handling: provider keys stay in the Node server process, not in browser JavaScript.

## Requirements

- Node.js 22 or newer
- API keys for whichever providers you want to test:
  - `OPENAI_API_KEY`
  - `XAI_API_KEY`
  - `ELEVENLABS_API_KEY`

No npm dependencies are required.

## Run Locally

```bash
git clone https://github.com/Val4evr/gpt-realtime-lab.git
cd gpt-realtime-lab

OPENAI_API_KEY=sk-... \
XAI_API_KEY=xai-... \
ELEVENLABS_API_KEY=sk_... \
npm start
```

Then open [http://localhost:5177](http://localhost:5177).

You can also copy `.env.example` to `.env` for your own reference, but the app does not automatically load `.env`; export variables in your shell or use your preferred environment loader.

## Test

```bash
npm test
```

The tests cover payload generation for OpenAI Realtime, OpenAI Translate, Grok Voice, and ElevenLabs agent creation.

## Security Notes

- Do not paste provider API keys into the browser UI.
- The local server mints short-lived OpenAI/xAI realtime credentials and ElevenLabs signed URLs.
- `.env`, `.env.*`, logs, test artifacts, and `node_modules` are ignored by git.
- Before publishing, run a secret scan such as:

```bash
rg -n "sk-(proj|live|test)?|sk_[a-z0-9]|xai-|ghp_|github_pat_" .
```

## Provider Notes

OpenAI Realtime Translate uses the dedicated translation client-secret and SDP endpoints. It intentionally does not expose voice or custom prompt controls because translation sessions have a different API shape than voice-agent sessions.

Grok Voice uses xAI's realtime WebSocket API. The local server requests an xAI realtime client secret, and the browser connects using the provider's short-lived WebSocket protocol token.

ElevenLabs mode creates a Conversational AI agent the first time you start a call if the Agent ID field is blank. Keep the generated Agent ID in the field if you want to reuse that same agent instead of creating another one.

## Project Structure

```text
public/
  app.js          Browser controller and realtime session lifecycle
  index.html     Three-tab UI
  styles.css     App styling
src/
  prompts.mjs    Staria cold-call prompt
  sessionBuilder.mjs
server.mjs       Local static server and provider credential proxy
test/
  sessionBuilder.test.mjs
```
