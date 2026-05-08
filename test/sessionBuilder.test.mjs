import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildRealtimePayload,
  buildSdpEndpoint,
  buildTranslatePayload,
  buildXaiPayload,
  buildXaiRealtimeUrl,
  buildElevenLabsAgentPayload,
  cloneDefaultState
} from "../src/sessionBuilder.mjs";

test("builds a realtime voice-agent payload with first-class settings", () => {
  const state = cloneDefaultState();
  const payload = buildRealtimePayload(state);

  assert.equal(payload.expires_after.seconds, 600);
  assert.equal(payload.session.type, "realtime");
  assert.equal(payload.session.model, "gpt-realtime-2");
  assert.deepEqual(payload.session.output_modalities, ["audio"]);
  assert.deepEqual(payload.session.reasoning, { effort: "low" });
  assert.equal(payload.session.audio.output.voice, "marin");
  assert.equal(payload.session.audio.input.turn_detection.type, "semantic_vad");
  assert.equal(payload.session.tools.length, 3);
});

test("uses the dedicated SDP endpoint for translation sessions", () => {
  assert.equal(
    buildSdpEndpoint("https://api.openai.com", "translate"),
    "https://api.openai.com/v1/realtime/translations"
  );
  assert.equal(
    buildSdpEndpoint("https://api.openai.com", "agent"),
    "https://api.openai.com/v1/realtime/calls"
  );
});

test("builds retention-ratio truncation only when selected", () => {
  const state = cloneDefaultState();
  state.realtime.truncationMode = "retention_ratio";
  state.realtime.retentionRatio = 0.75;
  state.realtime.postInstructionTokens = 5000;

  const payload = buildRealtimePayload(state);
  assert.equal(payload.session.truncation.type, "retention_ratio");
  assert.equal(payload.session.truncation.retention_ratio, 0.75);
  assert.equal(payload.session.truncation.token_limits.post_instructions, 5000);
});

test("builds a realtime translation client-secret payload", () => {
  const state = cloneDefaultState();
  state.translate.targetLanguage = "ca";

  const payload = buildTranslatePayload(state);
  assert.equal(payload.session.model, "gpt-realtime-translate");
  assert.equal(payload.session.audio.output.language, "ca");
  assert.equal(payload.session.audio.input.transcription.model, "gpt-realtime-whisper");
});

test("builds xAI Grok Voice websocket settings", () => {
  const state = cloneDefaultState();
  const payload = buildXaiPayload(state);

  assert.equal(payload.model, "grok-voice-think-fast-1.0");
  assert.equal(payload.session_update.type, "session.update");
  assert.equal(payload.session_update.session.voice, "eve");
  assert.equal(payload.session_update.session.audio.input.format.rate, 24000);
  assert.equal(
    buildXaiRealtimeUrl(payload.model),
    "wss://api.x.ai/v1/realtime?model=grok-voice-think-fast-1.0"
  );
});

test("builds an ElevenLabs lab agent payload", () => {
  const state = cloneDefaultState();
  const payload = buildElevenLabsAgentPayload(state);

  assert.equal(payload.name, "GPT Realtime Lab - Staria");
  assert.equal(payload.conversation_config.agent.language, "es");
  assert.equal(payload.conversation_config.asr.provider, "elevenlabs");
  assert.equal(payload.conversation_config.tts.voice_id, "IKne3meq5aSn9XLyUdCD");
});
