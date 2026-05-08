import { stariaColdCallPrompt } from "/src/prompts.mjs";
import {
  OPENAI_BASE_URLS,
  buildElevenLabsAgentPayload,
  buildPeerConnectionConfig,
  buildRealtimePayload,
  buildSdpEndpoint,
  buildTranslatePayload,
  buildXaiPayload,
  buildXaiRealtimeUrl,
  cloneDefaultState,
  elevenLabsModels,
  elevenLabsVoices,
  outputLanguages,
  realtimeModels,
  transcriptionModels,
  voices,
  xaiModels,
  xaiVoices
} from "/src/sessionBuilder.mjs";

const state = cloneDefaultState();
let activeTab = "openai";
let peerConnection = null;
let dataChannel = null;
let localStream = null;
let grokSocket = null;
let grokInputContext = null;
let grokOutputContext = null;
let grokInputSource = null;
let grokInputProcessor = null;
let grokOutputTime = 0;
let elevenSocket = null;
let elevenInputContext = null;
let elevenOutputContext = null;
let elevenInputSource = null;
let elevenInputProcessor = null;
let elevenOutputTime = 0;
const streamingTranscriptNodes = new Map();

const elements = {
  serverStatus: document.querySelector("#serverStatus"),
  connectionState: document.querySelector("#connectionState"),
  dataChannelState: document.querySelector("#dataChannelState"),
  startButton: document.querySelector("#startButton"),
  stopButton: document.querySelector("#stopButton"),
  sendTextButton: document.querySelector("#sendTextButton"),
  textMessage: document.querySelector("#textMessage"),
  remoteAudio: document.querySelector("#remoteAudio"),
  transcript: document.querySelector("#transcript"),
  payloadPreview: document.querySelector("#payloadPreview"),
  modeEyebrow: document.querySelector("#modeEyebrow"),
  modeTitle: document.querySelector("#modeTitle"),
  modeSummary: document.querySelector("#modeSummary"),
  customLanguage: document.querySelector("#customLanguage")
};

populateSelect("#baseUrl", OPENAI_BASE_URLS.map(([label, value]) => ({ label, value })));
populateSelect("#realtimeModel", realtimeModels.map((value) => ({ label: value, value })));
populateSelect("#voice", voices.map((value) => ({ label: value, value })));
populateSelect("#transcriptionModel", transcriptionModels.map((value) => ({ label: value, value })));
populateSelect("#translateTranscriptionModel", transcriptionModels.map((value) => ({ label: value, value })));
populateSelect("#targetLanguage", outputLanguages.map(([label, value]) => ({ label, value })));
populateSelect("#xaiModel", xaiModels.map((value) => ({ label: value, value })));
populateSelect("#xaiVoice", xaiVoices.map(([label, value]) => ({ label, value })));
populateSelect("#elevenVoice", elevenLabsVoices.map(([label, value]) => ({ label, value })));
populateSelect("#elevenModel", elevenLabsModels.map((value) => ({ label: value, value })));

bindInputs();
bindTabs();
bindActions();
renderMode();
renderPayload();
checkServer();

function populateSelect(selector, options) {
  const select = document.querySelector(selector);
  for (const option of options) {
    const node = document.createElement("option");
    node.value = option.value;
    node.textContent = option.label;
    select.append(node);
  }
}

function bindInputs() {
  for (const input of document.querySelectorAll("[data-bind]")) {
    const path = input.dataset.bind;
    setInputValue(input, getByPath(state, path));
    input.addEventListener("input", () => {
      setByPath(state, path, readInputValue(input));
      renderMode();
      renderPayload();
    });
    input.addEventListener("change", () => {
      setByPath(state, path, readInputValue(input));
      renderMode();
      renderPayload();
    });
  }

  elements.customLanguage.addEventListener("input", () => {
    const custom = elements.customLanguage.value.trim();
    if (custom) {
      state.translate.targetLanguage = custom;
      renderPayload();
    }
  });
}

function bindTabs() {
  for (const tab of document.querySelectorAll(".tab")) {
    tab.addEventListener("click", () => {
      activeTab = tab.dataset.tab;
      document.querySelectorAll(".tab").forEach((button) => button.classList.toggle("active", button === tab));
      renderMode();
      renderPayload();
    });
  }
}

function bindActions() {
  elements.startButton.addEventListener("click", startCall);
  elements.stopButton.addEventListener("click", stopCall);
  elements.sendTextButton.addEventListener("click", sendTextMessage);
  elements.textMessage.addEventListener("keydown", (event) => {
    if (event.key === "Enter") sendTextMessage();
  });
  document.querySelector("#clearLogButton").addEventListener("click", () => {
    elements.transcript.textContent = "";
  });
  document.querySelector("#resetPromptButton").addEventListener("click", () => {
    state.realtime.instructions = stariaColdCallPrompt;
    state.xai.instructions = stariaColdCallPrompt;
    state.elevenlabs.instructions = stariaColdCallPrompt;
    syncBoundInputs();
    renderPayload();
    logEvent("prompt", "Restored the Staria cold-call prompt in every provider tab.");
  });
  document.querySelector("#copyPromptButton").addEventListener("click", async () => {
    const prompt =
      activeTab === "xai"
        ? state.xai.instructions
        : activeTab === "elevenlabs"
          ? state.elevenlabs.instructions
          : state.realtime.instructions;
    await navigator.clipboard.writeText(prompt);
    logEvent("prompt", "Prompt copied to clipboard.");
  });
}

async function checkServer() {
  try {
    const response = await fetch("/api/health");
    const health = await response.json();
    const openaiReady = health.hasApiKey ? "OpenAI ready" : "OpenAI key missing";
    const xaiReady = health.hasXaiKey ? "xAI key loaded" : "xAI key missing";
    const elevenReady = health.hasElevenLabsKey ? "ElevenLabs key loaded" : "ElevenLabs key missing";
    elements.serverStatus.textContent = `${openaiReady} · ${xaiReady} · ${elevenReady}`;
    elements.serverStatus.className =
      health.hasApiKey || health.hasXaiKey || health.hasElevenLabsKey ? "status-card live" : "status-card error";
  } catch {
    elements.serverStatus.textContent = "Server unavailable";
    elements.serverStatus.className = "status-card error";
  }
}

function renderMode() {
  const openaiMode = state.common.openaiMode;
  for (const panel of document.querySelectorAll(".mode-panel")) {
    panel.classList.toggle("hidden", panel.dataset.panel !== activeTab);
  }
  document
    .querySelectorAll(".openai-agent-panel")
    .forEach((panel) => panel.classList.toggle("hidden", activeTab !== "openai" || openaiMode !== "agent"));
  document
    .querySelectorAll(".openai-translate-panel")
    .forEach((panel) => panel.classList.toggle("hidden", activeTab !== "openai" || openaiMode !== "translate"));

  const labels = {
    openai:
      openaiMode === "translate"
        ? [
            "live speech translation",
            "OpenAI Realtime Translate",
            "Stream microphone or tab audio into gpt-realtime-translate and listen to translated speech with transcript events."
          ]
        : [
            "roleplay voice agent",
            "OpenAI Staria cold-call simulator",
            "You play the Castelldefels Ayuntamiento. The agent qualifies the renovation project and books a technical meeting."
          ],
    xai: [
      "grok voice websocket",
      "Grok Voice comparison",
      "Compare xAI Grok Voice Think Fast with the same Staria cold-call prompt over a realtime WebSocket."
    ],
    elevenlabs: [
      "elevenlabs conversational ai",
      "ElevenLabs sales-agent comparison",
      "Create or reuse an ElevenLabs Conversational AI agent with Charlie's voice, live ASR, and the Staria cold-call script."
    ]
  };
  const [eyebrow, title, summary] = labels[activeTab] || labels.openai;
  elements.modeEyebrow.textContent = eyebrow;
  elements.modeTitle.textContent = title;
  elements.modeSummary.textContent = summary;
}

function renderPayload() {
  let payload;
  if (activeTab === "xai") payload = buildXaiPayload(state);
  else if (activeTab === "elevenlabs") payload = buildElevenLabsAgentPayload(state);
  else if (state.common.openaiMode === "translate") payload = buildTranslatePayload(state);
  else payload = buildRealtimePayload(state);

  elements.payloadPreview.textContent = JSON.stringify(redactPayload(payload), null, 2);
}

async function startCall() {
  if (peerConnection || grokSocket || elevenSocket) stopCall();
  setStatus("connecting", "idle");
  elements.startButton.disabled = true;

  try {
    if (activeTab === "xai") {
      await startGrokCall();
      return;
    }

    if (activeTab === "elevenlabs") {
      await startElevenLabsCall();
      return;
    }

    const openaiMode = state.common.openaiMode;
    const payload = openaiMode === "translate" ? buildTranslatePayload(state) : buildRealtimePayload(state);
    const clientSecret = await createClientSecret(payload);
    const secretValue = clientSecret.value || clientSecret.client_secret?.value;
    if (!secretValue) throw new Error("Client secret response did not contain a token value.");

    const pcConfig = buildPeerConnectionConfig(state.media);
    peerConnection = new RTCPeerConnection(pcConfig);
    dataChannel = peerConnection.createDataChannel("oai-events");
    wireDataChannel(dataChannel);

    peerConnection.ontrack = (event) => {
      elements.remoteAudio.srcObject = event.streams[0];
    };
    peerConnection.onconnectionstatechange = () => {
      setStatus(peerConnection.connectionState, peerConnection.connectionState === "connected" ? "live" : "idle");
    };

    localStream = await captureAudio();
    const [audioTrack] = localStream.getAudioTracks();
    if (!audioTrack) throw new Error("No audio track was captured.");
    peerConnection.addTrack(audioTrack, localStream);

    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    const sdpResponse = await fetch(buildSdpEndpoint(state.common.baseUrl, openaiMode), {
      method: "POST",
      body: offer.sdp,
      headers: {
        Authorization: `Bearer ${secretValue}`,
        "Content-Type": "application/sdp"
      }
    });
    if (!sdpResponse.ok) {
      throw new Error(`Realtime call failed: ${sdpResponse.status} ${await sdpResponse.text()}`);
    }

    await peerConnection.setRemoteDescription({
      type: "answer",
      sdp: await sdpResponse.text()
    });

    elements.stopButton.disabled = false;
    logEvent("session", `${openaiMode === "translate" ? "Translation" : "OpenAI voice-agent"} session started.`);
  } catch (error) {
    logEvent("error", error.message, "error");
    stopCall();
  } finally {
    elements.startButton.disabled = false;
  }
}

async function createClientSecret(payload) {
  const endpoint =
    activeTab === "xai"
      ? "/api/xai/client-secret"
      : state.common.openaiMode === "translate"
        ? "/api/translate/client-secret"
        : "/api/realtime/client-secret";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const text = await response.text();
  const parsed = parseMaybeJson(text);
  if (!response.ok) throw new Error(extractError(parsed, text, `Client secret failed: ${response.status}`));
  return parsed;
}

async function startGrokCall() {
  const payload = buildXaiPayload(state);
  const clientSecret = await createClientSecret(payload);
  const secretValue = clientSecret.value || clientSecret.client_secret?.value;
  if (!secretValue) throw new Error("xAI client secret response did not contain a token value.");

  localStream = await captureAudio();
  grokSocket = new WebSocket(buildXaiRealtimeUrl(state.xai.model), [`xai-client-secret.${secretValue}`]);
  grokOutputContext = new AudioContext({ sampleRate: Number(state.xai.outputFormatRate) });
  grokOutputTime = grokOutputContext.currentTime;

  grokSocket.addEventListener("open", async () => {
    setStatus("connected", "live");
    elements.stopButton.disabled = false;
    elements.sendTextButton.disabled = false;
    elements.dataChannelState.textContent = "websocket open";
    elements.dataChannelState.className = "pill live";
    grokSocket.send(JSON.stringify(payload.session_update));
    await startGrokMicStreaming();
    logEvent("session", "Grok Voice session started.");
  });

  grokSocket.addEventListener("message", (event) => {
    handleGrokEvent(parseMaybeJson(event.data));
  });

  grokSocket.addEventListener("close", () => {
    elements.sendTextButton.disabled = true;
    elements.dataChannelState.textContent = "websocket closed";
    elements.dataChannelState.className = "pill idle";
    if (elements.connectionState.textContent !== "idle") setStatus("closed", "idle");
  });

  grokSocket.addEventListener("error", () => {
    logEvent("error", "Grok websocket error. Check xAI key permissions and credits.", "error");
  });
}

async function startGrokMicStreaming() {
  if (!localStream || grokSocket?.readyState !== WebSocket.OPEN) return;
  grokInputContext = new AudioContext({ sampleRate: Number(state.xai.inputFormatRate) });
  grokInputSource = grokInputContext.createMediaStreamSource(localStream);
  grokInputProcessor = grokInputContext.createScriptProcessor(4096, 1, 1);
  grokInputProcessor.onaudioprocess = (event) => {
    if (grokSocket?.readyState !== WebSocket.OPEN) return;
    grokSocket.send(
      JSON.stringify({
        type: "input_audio_buffer.append",
        audio: floatToPcm16Base64(event.inputBuffer.getChannelData(0))
      })
    );
  };
  grokInputSource.connect(grokInputProcessor);
  grokInputProcessor.connect(grokInputContext.destination);
}

async function startElevenLabsCall() {
  let agentId = state.elevenlabs.agentId.trim();
  if (!agentId) {
    logEvent("elevenlabs", "Creating a Conversational AI agent from the current settings...");
    const created = await postJson("/api/elevenlabs/create-agent", buildElevenLabsAgentPayload(state));
    agentId = created.agent_id || created.agentId || created.id;
    if (!agentId) throw new Error("ElevenLabs create-agent response did not include an agent_id.");
    state.elevenlabs.agentId = agentId;
    syncBoundInputs();
    renderPayload();
    logEvent("elevenlabs", `Created agent ${agentId}.`);
  }

  const signed = await postJson("/api/elevenlabs/signed-url", { agentId });
  const signedUrl = signed.signed_url || signed.signedUrl || signed.url;
  if (!signedUrl) throw new Error("ElevenLabs signed-url response did not include a signed_url.");

  localStream = await captureAudio();
  elevenSocket = new WebSocket(signedUrl);
  elevenOutputContext = new AudioContext({ sampleRate: Number(state.elevenlabs.inputRate) });
  elevenOutputTime = elevenOutputContext.currentTime;

  elevenSocket.addEventListener("open", async () => {
    setStatus("connected", "live");
    elements.stopButton.disabled = false;
    elements.sendTextButton.disabled = false;
    elements.dataChannelState.textContent = "websocket open";
    elements.dataChannelState.className = "pill live";
    elevenSocket.send(
      JSON.stringify({
        type: "conversation_initiation_client_data",
        conversation_config_override: {
          agent: {
            prompt: { prompt: state.elevenlabs.instructions },
            first_message: state.elevenlabs.firstMessage,
            language: state.elevenlabs.language
          }
        }
      })
    );
    await startElevenLabsMicStreaming();
    logEvent("session", "ElevenLabs conversation started.");
  });

  elevenSocket.addEventListener("message", (event) => {
    handleElevenLabsEvent(parseMaybeJson(event.data));
  });

  elevenSocket.addEventListener("close", () => {
    elements.sendTextButton.disabled = true;
    elements.dataChannelState.textContent = "websocket closed";
    elements.dataChannelState.className = "pill idle";
    if (elements.connectionState.textContent !== "idle") setStatus("closed", "idle");
  });

  elevenSocket.addEventListener("error", () => {
    logEvent("error", "ElevenLabs websocket error. Check the agent ID, key, and account permissions.", "error");
  });
}

async function startElevenLabsMicStreaming() {
  if (!localStream || elevenSocket?.readyState !== WebSocket.OPEN) return;
  elevenInputContext = new AudioContext({ sampleRate: Number(state.elevenlabs.inputRate) });
  elevenInputSource = elevenInputContext.createMediaStreamSource(localStream);
  elevenInputProcessor = elevenInputContext.createScriptProcessor(4096, 1, 1);
  elevenInputProcessor.onaudioprocess = (event) => {
    if (elevenSocket?.readyState !== WebSocket.OPEN) return;
    elevenSocket.send(
      JSON.stringify({
        user_audio_chunk: floatToPcm16Base64(event.inputBuffer.getChannelData(0))
      })
    );
  };
  elevenInputSource.connect(elevenInputProcessor);
  elevenInputProcessor.connect(elevenInputContext.destination);
}

async function captureAudio() {
  if (state.media.source === "display") {
    return navigator.mediaDevices.getDisplayMedia({
      video: false,
      audio: {
        echoCancellation: state.media.echoCancellation,
        noiseSuppression: state.media.noiseSuppression,
        autoGainControl: state.media.autoGainControl
      }
    });
  }

  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: state.media.echoCancellation,
      noiseSuppression: state.media.noiseSuppression,
      autoGainControl: state.media.autoGainControl
    }
  });
}

function wireDataChannel(channel) {
  channel.addEventListener("open", () => {
    elements.sendTextButton.disabled = state.common.openaiMode === "translate";
    elements.dataChannelState.textContent = "data channel open";
    elements.dataChannelState.className = "pill live";
  });
  channel.addEventListener("close", () => {
    elements.sendTextButton.disabled = true;
    elements.dataChannelState.textContent = "data channel closed";
    elements.dataChannelState.className = "pill idle";
  });
  channel.addEventListener("message", (event) => {
    handleRealtimeEvent(parseMaybeJson(event.data));
  });
}

function handleRealtimeEvent(event) {
  if (!event?.type) {
    logEvent("message", JSON.stringify(event, null, 2));
    return;
  }

  if (event.type === "error") {
    logEvent("error", event.error?.message || JSON.stringify(event), "error");
    return;
  }

  if (event.type.includes("transcript") || event.type.includes("transcription")) {
    handleTranscriptEvent(event);
    return;
  }

  if (event.type === "response.output_text.delta" || event.type === "response.text.delta") {
    logEvent(event.type, event.delta || "");
    return;
  }

  if (event.type === "response.function_call_arguments.done") {
    const args = parseMaybeJson(event.arguments || "{}");
    logEvent(event.name || "tool_call", JSON.stringify(args, null, 2), "tool");
    sendToolResult(event.call_id, { ok: true, recorded_locally: true });
    return;
  }

  if (event.type === "response.done") {
    const usage = event.response?.usage ? `\n${JSON.stringify(event.response.usage, null, 2)}` : "";
    logEvent("response.done", `Done${usage}`);
    return;
  }

  if (["session.created", "session.updated", "input_audio_buffer.speech_started", "input_audio_buffer.speech_stopped"].includes(event.type)) {
    logEvent(event.type, event.session?.id || event.item_id || "");
  }
}

function handleGrokEvent(event) {
  if (!event?.type) {
    logEvent("grok", JSON.stringify(event, null, 2));
    return;
  }

  if (event.type === "error") {
    logEvent("error", event.error?.message || JSON.stringify(event), "error");
    return;
  }

  if (event.type === "response.output_audio.delta" && event.delta) {
    playPcm16Base64(event.delta, Number(state.xai.outputFormatRate), "grok");
    return;
  }

  if (event.type.includes("transcript") || event.type.includes("transcription")) {
    handleTranscriptEvent(event);
    return;
  }

  if (event.type === "response.text.delta" || event.type === "response.output_text.delta") {
    logEvent(event.type, event.delta || "");
    return;
  }

  if (event.type === "response.function_call_arguments.done") {
    const args = parseMaybeJson(event.arguments || "{}");
    logEvent(event.name || "grok_tool_call", JSON.stringify(args, null, 2), "tool");
    sendGrokToolResult(event.call_id, { ok: true, recorded_locally: true });
    return;
  }

  if (["session.created", "session.updated", "conversation.created", "response.done"].includes(event.type)) {
    logEvent(event.type, event.session?.id || event.conversation?.id || "Done");
  }
}

function handleElevenLabsEvent(event) {
  if (!event?.type) {
    logEvent("elevenlabs", JSON.stringify(event, null, 2));
    return;
  }

  if (event.type === "ping") {
    elevenSocket?.send(JSON.stringify({ type: "pong", event_id: event.ping_event?.event_id || event.event_id }));
    return;
  }

  if (event.type === "audio" && event.audio_event?.audio_base_64) {
    playPcm16Base64(event.audio_event.audio_base_64, Number(state.elevenlabs.inputRate), "elevenlabs");
    return;
  }

  if (event.type === "user_transcript" && event.user_transcription_event?.user_transcript) {
    logEvent("you", event.user_transcription_event.user_transcript);
    return;
  }

  if (event.type === "agent_response" && event.agent_response_event?.agent_response) {
    logEvent("elevenlabs", event.agent_response_event.agent_response);
    return;
  }

  if (event.type === "agent_response_correction" && event.correction_event?.corrected_agent_response) {
    logEvent("elevenlabs correction", event.correction_event.corrected_agent_response);
    return;
  }

  if (event.type === "agent_chat_response_part" && event.agent_chat_response_part_event?.text) {
    logEvent("elevenlabs", event.agent_chat_response_part_event.text);
    return;
  }

  if (["conversation_initiation_metadata", "vad_score"].includes(event.type)) return;
  logEvent(event.type, JSON.stringify(event, null, 2));
}

function sendToolResult(callId, output) {
  if (!callId || dataChannel?.readyState !== "open") return;
  dataChannel.send(
    JSON.stringify({
      type: "conversation.item.create",
      item: {
        type: "function_call_output",
        call_id: callId,
        output: JSON.stringify(output)
      }
    })
  );
  dataChannel.send(JSON.stringify({ type: "response.create" }));
}

function sendGrokToolResult(callId, output) {
  if (!callId || grokSocket?.readyState !== WebSocket.OPEN) return;
  grokSocket.send(
    JSON.stringify({
      type: "conversation.item.create",
      item: {
        type: "function_call_output",
        call_id: callId,
        output: JSON.stringify(output)
      }
    })
  );
  grokSocket.send(JSON.stringify({ type: "response.create" }));
}

function sendTextMessage() {
  const text = elements.textMessage.value.trim();
  if (!text) return;

  if (activeTab === "openai" && state.common.openaiMode === "translate") {
    logEvent("translation", "Typed messages are disabled for translation sessions; stream audio instead.");
    return;
  }

  if (activeTab === "xai") {
    if (grokSocket?.readyState !== WebSocket.OPEN) return;
    grokSocket.send(
      JSON.stringify({
        type: "conversation.item.create",
        item: {
          type: "message",
          role: "user",
          content: [{ type: "input_text", text }]
        }
      })
    );
    grokSocket.send(JSON.stringify({ type: "response.create" }));
    logEvent("you", text);
    elements.textMessage.value = "";
    return;
  }

  if (activeTab === "elevenlabs") {
    if (elevenSocket?.readyState !== WebSocket.OPEN) return;
    elevenSocket.send(
      JSON.stringify({
        type: "contextual_update",
        text: `User typed in the lab UI: ${text}`
      })
    );
    logEvent("you", text);
    elements.textMessage.value = "";
    return;
  }

  if (dataChannel?.readyState !== "open") return;
  dataChannel.send(
    JSON.stringify({
      type: "conversation.item.create",
      item: {
        type: "message",
        role: "user",
        content: [{ type: "input_text", text }]
      }
    })
  );
  dataChannel.send(JSON.stringify({ type: "response.create" }));
  logEvent("you", text);
  elements.textMessage.value = "";
}

function stopCall() {
  if (dataChannel) dataChannel.close();
  if (peerConnection) peerConnection.close();
  if (grokSocket) grokSocket.close();
  if (elevenSocket) elevenSocket.close();
  if (grokInputProcessor) grokInputProcessor.disconnect();
  if (grokInputSource) grokInputSource.disconnect();
  if (grokInputContext) grokInputContext.close();
  if (grokOutputContext) grokOutputContext.close();
  if (elevenInputProcessor) elevenInputProcessor.disconnect();
  if (elevenInputSource) elevenInputSource.disconnect();
  if (elevenInputContext) elevenInputContext.close();
  if (elevenOutputContext) elevenOutputContext.close();
  if (localStream) localStream.getTracks().forEach((track) => track.stop());

  dataChannel = null;
  peerConnection = null;
  grokSocket = null;
  grokInputContext = null;
  grokOutputContext = null;
  grokInputSource = null;
  grokInputProcessor = null;
  elevenSocket = null;
  elevenInputContext = null;
  elevenOutputContext = null;
  elevenInputSource = null;
  elevenInputProcessor = null;
  localStream = null;
  grokOutputTime = 0;
  elevenOutputTime = 0;
  elements.remoteAudio.srcObject = null;
  elements.stopButton.disabled = true;
  elements.sendTextButton.disabled = true;
  elements.dataChannelState.textContent = "closed";
  elements.dataChannelState.className = "pill idle";
  setStatus("idle", "idle");
}

function floatToPcm16Base64(float32) {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let index = 0; index < float32.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, float32[index]));
    view.setInt16(index * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return arrayBufferToBase64(buffer);
}

function playPcm16Base64(base64, sampleRate, provider) {
  const audioContext = provider === "elevenlabs" ? elevenOutputContext : grokOutputContext;
  if (!audioContext) return;

  const bytes = base64ToUint8Array(base64);
  const samples = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const audioBuffer = audioContext.createBuffer(1, samples.length, sampleRate);
  const channel = audioBuffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) {
    channel[index] = samples[index] / 32768;
  }

  const source = audioContext.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(audioContext.destination);
  const previousTime = provider === "elevenlabs" ? elevenOutputTime : grokOutputTime;
  const startAt = Math.max(audioContext.currentTime, previousTime);
  source.start(startAt);
  if (provider === "elevenlabs") elevenOutputTime = startAt + audioBuffer.duration;
  else grokOutputTime = startAt + audioBuffer.duration;
}

function handleTranscriptEvent(event) {
  const text =
    event.transcript ||
    event.delta ||
    event.item?.content?.map((item) => item.transcript).filter(Boolean).join("\n") ||
    "";
  if (!text) return;

  const isDelta = event.type.endsWith(".delta");
  const streamKey = `${event.response_id || "response"}:${event.item_id || event.output_index || 0}:${event.content_index || 0}`;

  if (isDelta) {
    let record = streamingTranscriptNodes.get(streamKey);
    if (!record) {
      const node = logEvent(event.type.replace(".delta", ""), "", "streaming");
      record = { node, paragraph: node.querySelector("p"), text: "" };
      streamingTranscriptNodes.set(streamKey, record);
    }
    record.text += text;
    record.paragraph.textContent = record.text;
    return;
  }

  const record = streamingTranscriptNodes.get(streamKey);
  if (record) {
    record.node.querySelector("strong").textContent = event.type;
    record.paragraph.textContent = text;
    streamingTranscriptNodes.delete(streamKey);
    return;
  }

  logEvent(event.type, text);
}

function logEvent(title, body, kind = "") {
  const node = document.createElement("article");
  node.className = `event ${kind}`.trim();
  const strong = document.createElement("strong");
  strong.textContent = title;
  const paragraph = document.createElement("p");
  paragraph.textContent = body;
  node.append(strong, paragraph);
  elements.transcript.prepend(node);
  return node;
}

function setStatus(text, className) {
  elements.connectionState.textContent = text;
  elements.connectionState.className = `pill ${className}`;
}

function syncBoundInputs() {
  for (const input of document.querySelectorAll("[data-bind]")) {
    setInputValue(input, getByPath(state, input.dataset.bind));
  }
}

function setInputValue(input, value) {
  if (input.type === "checkbox") input.checked = Boolean(value);
  else input.value = value ?? "";
}

function readInputValue(input) {
  if (input.type === "checkbox") return input.checked;
  if (input.type === "number" || input.type === "range") return Number(input.value);
  return input.value;
}

function getByPath(object, path) {
  return path.split(".").reduce((target, key) => target?.[key], object);
}

function setByPath(object, path, value) {
  const parts = path.split(".");
  const last = parts.pop();
  const target = parts.reduce((cursor, key) => cursor[key], object);
  target[last] = value;
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const text = await response.text();
  const parsed = parseMaybeJson(text);
  if (!response.ok) throw new Error(extractError(parsed, text, `${url} failed: ${response.status}`));
  return parsed;
}

function parseMaybeJson(text) {
  if (typeof text !== "string") return text;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function extractError(parsed, text, fallback) {
  return (
    parsed?.error?.message ||
    (typeof parsed?.error === "string" ? parsed.error : "") ||
    parsed?.message ||
    (typeof parsed === "string" ? parsed : "") ||
    text ||
    fallback
  );
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function redactPayload(payload) {
  return {
    ...payload,
    safetyIdentifier: payload.safetyIdentifier ? "[set]" : ""
  };
}
