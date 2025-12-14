import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import OpenAI from "openai";

// In-memory store for synchronous providers (OpenAI)
const store = new Map();

// Defaults
const DEFAULT_OPENAI_MODEL = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1";
const DEFAULT_REPLICATE_VERSION =
  process.env.REPLICATE_MODEL_VERSION ||
  "b199f118e2133894551cc59ff0777276e275cf64e9e8e0369ca6c4c599097890"; // lucataco/ip_adapter-face-inpaint
const DEFAULT_PROMPT = "friendly illustrated kid, storybook style, soft pastel lighting";

function bufferToDataUri(buffer, mime) {
  const b64 = buffer.toString("base64");
  return `data:${mime};base64,${b64}`;
}

// OpenAI helper
function getOpenAIClient() {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("Missing OPENAI_API_KEY in server/.env");
  return new OpenAI({ apiKey: key });
}

// Replicate helpers
async function replicateRequest(path, { method = "GET", body, token }) {
  const res = await fetch(`https://api.replicate.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Token ${token}`,
      "Content-Type": "application/json"
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.detail || data?.error || `Replicate request failed (${res.status})`;
    const err = new Error(message);
    err.response = data;
    throw err;
  }
  return data;
}

async function createWithReplicate({ faceBuffer, faceMime, prompt, strength }) {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) throw new Error("Missing REPLICATE_API_TOKEN");

  const templatePath = process.env.TEMPLATE_PATH || "../assets/illustration.png";
  const templateBuffer = await fs.readFile(templatePath);

  const body = {
    version: DEFAULT_REPLICATE_VERSION,
    input: {
      face_image: bufferToDataUri(faceBuffer, faceMime || "image/png"),
      source_image: bufferToDataUri(templateBuffer, "image/png"),
      prompt: prompt?.trim() || DEFAULT_PROMPT,
      strength: Number.isFinite(strength) ? strength : 0.7,
      num_outputs: 1,
      blur_amount: 0
    }
  };

  const prediction = await replicateRequest("/predictions", {
    method: "POST",
    token,
    body
  });

  return {
    id: `replicate:${prediction.id}`,
    status: prediction.status,
    outputUrl: null,
    error: null
  };
}

async function getReplicatePrediction(id) {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) throw new Error("Missing REPLICATE_API_TOKEN");
  const prediction = await replicateRequest(`/predictions/${id}`, { token });
  const outputUrl = Array.isArray(prediction.output) ? prediction.output[0] : prediction.output;
  return {
    id: `replicate:${prediction.id}`,
    status: prediction.status,
    outputUrl: outputUrl ?? null,
    error: prediction.error ?? null
  };
}

async function createWithOpenAI({ prompt }) {
  const client = getOpenAIClient();
  const id = crypto.randomUUID();
  store.set(id, { id, status: "processing", outputUrl: null, error: null });

  const finalPrompt = prompt?.trim() || DEFAULT_PROMPT;

  const response = await client.images.generate({
    model: DEFAULT_OPENAI_MODEL,
    prompt: finalPrompt,
    size: "1024x1024"
  });

  const url = response.data?.[0]?.url;
  const b64 = response.data?.[0]?.b64_json;
  const outputUrl = url || (b64 ? bufferToDataUri(Buffer.from(b64, "base64"), "image/png") : null);
  if (!outputUrl) throw new Error("No image returned");

  const result = { id, status: "succeeded", outputUrl, error: null };
  store.set(id, result);
  return result;
}

export async function createPersonalization({ faceBuffer, faceMime, prompt, strength }) {
  const hasReplicate = Boolean(process.env.REPLICATE_API_TOKEN);
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY);

  // Prefer face-conditioned Replicate if configured; fallback to OpenAI prompt-only.
  if (hasReplicate) {
    try {
      return await createWithReplicate({ faceBuffer, faceMime, prompt, strength });
    } catch (err) {
      console.warn("Replicate failed, falling back to OpenAI (if available):", err?.message || err);
      if (!hasOpenAI) throw err;
    }
  }

  if (!hasOpenAI) {
    throw new Error("No AI provider configured. Set REPLICATE_API_TOKEN or OPENAI_API_KEY.");
  }

  return createWithOpenAI({ prompt });
}

export async function getPrediction(id) {
  if (id?.startsWith("replicate:")) {
    const realId = id.replace("replicate:", "");
    return getReplicatePrediction(realId);
  }

  const prediction = store.get(id);
  if (!prediction) throw new Error("prediction not found");
  return prediction;
}
