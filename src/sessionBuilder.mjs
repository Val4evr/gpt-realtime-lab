import { stariaColdCallPrompt } from "./prompts.mjs";

export const OPENAI_BASE_URLS = [
  ["Global", "https://api.openai.com"],
  ["US", "https://us.api.openai.com"],
  ["EU", "https://eu.api.openai.com"],
  ["Australia", "https://au.api.openai.com"],
  ["Canada", "https://ca.api.openai.com"],
  ["Japan", "https://jp.api.openai.com"],
  ["India", "https://in.api.openai.com"],
  ["Singapore", "https://sg.api.openai.com"],
  ["South Korea", "https://kr.api.openai.com"],
  ["United Kingdom", "https://gb.api.openai.com"],
  ["United Arab Emirates", "https://ae.api.openai.com"]
];

export const DEFAULT_STATE = {
  common: {
    openaiMode: "agent",
    baseUrl: "https://api.openai.com",
    ttlSeconds: 600,
    safetyIdentifier: "local-realtime-lab"
  },
  media: {
    source: "microphone",
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    iceServers: ""
  },
  realtime: {
    model: "gpt-realtime-2",
    instructions: stariaColdCallPrompt,
    reasoningEffort: "low",
    outputModality: "audio",
    voice: "marin",
    outputSpeed: 1,
    inputFormatType: "audio/pcm",
    inputFormatRate: 24000,
    outputFormatType: "audio/pcm",
    outputFormatRate: 24000,
    transcriptionEnabled: true,
    transcriptionModel: "gpt-realtime-whisper",
    transcriptionLanguage: "",
    transcriptionPrompt: "",
    noiseReduction: "near_field",
    turnDetection: "semantic_vad",
    vadThreshold: 0.5,
    prefixPaddingMs: 300,
    silenceDurationMs: 500,
    semanticEagerness: "auto",
    createResponse: true,
    interruptResponse: true,
    toolChoice: "auto",
    includeWaitTool: true,
    includeMeetingTool: true,
    includeDispositionTool: true,
    maxOutputMode: "inf",
    maxOutputTokens: 4096,
    tracing: "auto",
    truncationMode: "auto",
    retentionRatio: 0.8,
    postInstructionTokens: 8000,
    promptId: "",
    promptVersion: "",
    legacyTemperatureEnabled: false,
    legacyTemperature: 0.8
  },
  translate: {
    model: "gpt-realtime-translate",
    targetLanguage: "es",
    transcriptionEnabled: true,
    transcriptionModel: "gpt-realtime-whisper",
    noiseReduction: "near_field"
  },
  xai: {
    model: "grok-voice-think-fast-1.0",
    instructions: stariaColdCallPrompt,
    voice: "eve",
    inputFormatType: "audio/pcm",
    inputFormatRate: 24000,
    outputFormatType: "audio/pcm",
    outputFormatRate: 24000,
    turnDetection: "server_vad",
    vadThreshold: 0.85,
    prefixPaddingMs: 333,
    silenceDurationMs: 700,
    includeWaitTool: true,
    includeMeetingTool: true,
    includeDispositionTool: true
  },
  elevenlabs: {
    agentId: "",
    name: "GPT Realtime Lab - Staria",
    instructions: stariaColdCallPrompt,
    firstMessage: "Hola, soy de Staria Technologies. Te llamo por la reforma de la plaza de Castelldefels.",
    language: "es",
    llm: "gpt-4o-mini",
    voiceId: "IKne3meq5aSn9XLyUdCD",
    ttsModel: "eleven_turbo_v2_5",
    inputFormat: "pcm_16000",
    inputRate: 16000
  }
};

export const realtimeModels = [
  "gpt-realtime-2",
  "gpt-realtime-1.5",
  "gpt-realtime",
  "gpt-realtime-mini",
  "gpt-4o-realtime-preview-2025-06-03"
];

export const voices = [
  "alloy",
  "ash",
  "ballad",
  "coral",
  "echo",
  "fable",
  "marin",
  "nova",
  "onyx",
  "sage",
  "shimmer",
  "verse"
];

export const outputLanguages = [
  ["Arabic", "ar"],
  ["Chinese", "zh"],
  ["English", "en"],
  ["French", "fr"],
  ["German", "de"],
  ["Hindi", "hi"],
  ["Italian", "it"],
  ["Japanese", "ja"],
  ["Korean", "ko"],
  ["Portuguese", "pt"],
  ["Russian", "ru"],
  ["Spanish", "es"],
  ["Turkish", "tr"]
];

export const transcriptionModels = [
  "gpt-realtime-whisper",
  "gpt-4o-transcribe",
  "gpt-4o-mini-transcribe",
  "whisper-1"
];

export const xaiModels = [
  "grok-voice-think-fast-1.0",
  "grok-voice-fast-1.0"
];

export const xaiVoices = [
  ["Eve - energetic", "eve"],
  ["Ara - warm", "ara"],
  ["Rex - professional", "rex"],
  ["Sal - balanced", "sal"],
  ["Leo - authoritative", "leo"]
];

export const elevenLabsVoices = [
  ["Charlie - deep, confident, energetic", "IKne3meq5aSn9XLyUdCD"],
  ["Roger - laid-back, resonant", "CwhRBWXzGAHq8TQ4Fs17"],
  ["Sarah - mature, reassuring, confident", "EXAVITQu4vr4xnSDxMaL"],
  ["George - warm storyteller", "JBFqnCBsd6RMkjVDRZzb"],
  ["Alice - clear educator", "Xb7hH8MSUJpSbSDYk0k2"]
];

export const elevenLabsModels = [
  "eleven_turbo_v2_5",
  "eleven_flash_v2_5",
  "eleven_multilingual_v2"
];

export function cloneDefaultState() {
  return structuredClone(DEFAULT_STATE);
}

export function buildExpiresAfter(ttlSeconds) {
  return {
    anchor: "created_at",
    seconds: clampInteger(ttlSeconds, 60, 3600)
  };
}

export function buildRealtimePayload(state) {
  const settings = state.realtime;
  const session = {
    type: "realtime",
    model: settings.model,
    instructions: settings.instructions,
    output_modalities: [settings.outputModality],
    audio: {
      input: {
        format: {
          type: settings.inputFormatType,
          rate: Number(settings.inputFormatRate)
        },
        transcription: buildTranscription(settings),
        noise_reduction: buildNoiseReduction(settings.noiseReduction),
        turn_detection: buildTurnDetection(settings)
      },
      output: {
        format: {
          type: settings.outputFormatType,
          rate: Number(settings.outputFormatRate)
        },
        voice: settings.voice,
        speed: Number(settings.outputSpeed)
      }
    },
    tool_choice: settings.toolChoice,
    tools: buildTools(settings),
    max_output_tokens:
      settings.maxOutputMode === "inf" ? "inf" : clampInteger(settings.maxOutputTokens, 1, 32768),
    tracing: settings.tracing === "off" ? null : settings.tracing,
    truncation: buildTruncation(settings)
  };

  if (settings.model === "gpt-realtime-2") {
    session.reasoning = { effort: settings.reasoningEffort };
  }

  if (settings.promptId.trim()) {
    session.prompt = {
      id: settings.promptId.trim(),
      ...(settings.promptVersion.trim() ? { version: settings.promptVersion.trim() } : {})
    };
  }

  if (settings.legacyTemperatureEnabled) {
    session.temperature = Number(settings.legacyTemperature);
  }

  return {
    baseUrl: state.common.baseUrl,
    safetyIdentifier: state.common.safetyIdentifier,
    expires_after: buildExpiresAfter(state.common.ttlSeconds),
    session
  };
}

export function buildTranslatePayload(state) {
  const settings = state.translate;
  return {
    baseUrl: state.common.baseUrl,
    safetyIdentifier: state.common.safetyIdentifier,
    expires_after: buildExpiresAfter(state.common.ttlSeconds),
    session: {
      model: settings.model,
      audio: {
        input: {
          transcription: settings.transcriptionEnabled
            ? { model: settings.transcriptionModel }
            : null,
          noise_reduction: buildNoiseReduction(settings.noiseReduction)
        },
        output: {
          language: settings.targetLanguage
        }
      }
    }
  };
}

export function buildXaiSessionUpdate(state) {
  const settings = state.xai;
  return {
    type: "session.update",
    session: {
      instructions: settings.instructions,
      voice: settings.voice,
      turn_detection: buildXaiTurnDetection(settings),
      audio: {
        input: {
          format: {
            type: settings.inputFormatType,
            rate: Number(settings.inputFormatRate)
          }
        },
        output: {
          format: {
            type: settings.outputFormatType,
            rate: Number(settings.outputFormatRate)
          }
        }
      },
      tools: buildTools(settings)
    }
  };
}

export function buildXaiPayload(state) {
  return {
    model: state.xai.model,
    session_update: buildXaiSessionUpdate(state)
  };
}

export function buildXaiRealtimeUrl(model) {
  const url = new URL("wss://api.x.ai/v1/realtime");
  url.searchParams.set("model", model);
  return url.toString();
}

export function buildElevenLabsAgentPayload(state) {
  const settings = state.elevenlabs;
  return {
    name: settings.name,
    conversation_config: {
      agent: {
        prompt: {
          prompt: settings.instructions,
          llm: settings.llm
        },
        first_message: settings.firstMessage,
        language: settings.language
      },
      asr: {
        quality: "high",
        provider: "elevenlabs",
        user_input_audio_format: settings.inputFormat,
        keywords: ["Staria", "Castelldefels", "Ajuntament", "alumbrado", "iluminacion solar"]
      },
      turn: {
        turn_timeout: 7,
        mode: "silence",
        silence_end_call_timeout: -1,
        turn_eagerness: "normal"
      },
      tts: {
        model_id: settings.ttsModel,
        voice_id: settings.voiceId
      }
    },
    tags: ["gpt-realtime-lab", "staria"]
  };
}

export function buildPeerConnectionConfig(mediaState) {
  const iceServers = mediaState.iceServers
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((urls) => ({ urls }));
  return iceServers.length > 0 ? { iceServers } : {};
}

export function buildSdpEndpoint(baseUrl, mode) {
  const path = mode === "translate" ? "/v1/realtime/translations" : "/v1/realtime/calls";
  return `${baseUrl}${path}`;
}

function buildTranscription(settings) {
  if (!settings.transcriptionEnabled) return null;
  return {
    model: settings.transcriptionModel,
    ...(settings.transcriptionLanguage.trim() ? { language: settings.transcriptionLanguage.trim() } : {}),
    ...(settings.transcriptionPrompt.trim() ? { prompt: settings.transcriptionPrompt.trim() } : {})
  };
}

function buildNoiseReduction(value) {
  if (value === "off") return null;
  return { type: value };
}

function buildTurnDetection(settings) {
  if (settings.turnDetection === "off") return null;
  if (settings.turnDetection === "semantic_vad") {
    return {
      type: "semantic_vad",
      eagerness: settings.semanticEagerness,
      create_response: Boolean(settings.createResponse),
      interrupt_response: Boolean(settings.interruptResponse)
    };
  }
  return {
    type: "server_vad",
    threshold: Number(settings.vadThreshold),
    prefix_padding_ms: clampInteger(settings.prefixPaddingMs, 0, 2000),
    silence_duration_ms: clampInteger(settings.silenceDurationMs, 100, 3000),
    create_response: Boolean(settings.createResponse),
    interrupt_response: Boolean(settings.interruptResponse)
  };
}

function buildXaiTurnDetection(settings) {
  if (settings.turnDetection === "off") return null;
  return {
    type: "server_vad",
    threshold: Number(settings.vadThreshold),
    prefix_padding_ms: clampInteger(settings.prefixPaddingMs, 0, 10000),
    silence_duration_ms: clampInteger(settings.silenceDurationMs, 0, 10000)
  };
}

function buildTruncation(settings) {
  if (settings.truncationMode === "disabled") return "disabled";
  if (settings.truncationMode === "retention_ratio") {
    return {
      type: "retention_ratio",
      retention_ratio: Number(settings.retentionRatio),
      token_limits: {
        post_instructions: clampInteger(settings.postInstructionTokens, 1, 128000)
      }
    };
  }
  return "auto";
}

function buildTools(settings) {
  const tools = [];
  if (settings.includeWaitTool) {
    tools.push({
      type: "function",
      name: "wait_for_user",
      description:
        "Call this when the latest audio is silence, background noise, a side conversation, or not addressed to the assistant.",
      parameters: {
        type: "object",
        properties: {},
        required: []
      }
    });
  }

  if (settings.includeMeetingTool) {
    tools.push({
      type: "function",
      name: "record_meeting_interest",
      description:
        "Record the caller's meeting interest, proposed times, objections, and next step. This is a local roleplay note only.",
      parameters: {
        type: "object",
        properties: {
          outcome: {
            type: "string",
            enum: ["booked", "send_info", "referred", "not_now", "not_interested", "unknown"]
          },
          proposed_times: {
            type: "array",
            items: { type: "string" }
          },
          objections: {
            type: "array",
            items: { type: "string" }
          },
          next_step: { type: "string" }
        },
        required: ["outcome", "next_step"]
      }
    });
  }

  if (settings.includeDispositionTool) {
    tools.push({
      type: "function",
      name: "mark_call_disposition",
      description:
        "Classify the municipality contact's role, authority, and sentiment during the roleplay.",
      parameters: {
        type: "object",
        properties: {
          persona: {
            type: "string",
            enum: ["technical", "political", "procurement", "gatekeeper", "unknown"]
          },
          authority_level: {
            type: "string",
            enum: ["decision_maker", "influencer", "gatekeeper", "unknown"]
          },
          sentiment: {
            type: "string",
            enum: ["curious", "neutral", "skeptical", "busy", "hostile"]
          },
          notes: { type: "string" }
        },
        required: ["persona", "authority_level", "sentiment"]
      }
    });
  }

  return tools;
}

function clampInteger(value, min, max) {
  const number = Number.parseInt(value, 10);
  if (Number.isNaN(number)) return min;
  return Math.min(max, Math.max(min, number));
}
