// Central Gemini AI client — single source of truth for the model name.
// If gemini-flash-latest returns 404, the helper below falls back to gemini-pro.
import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "", { apiVersion: "v1beta" });


// Try models in order. The first one that works is used for the session.
const MODEL_PRIORITY = [
  "gemini-flash-latest",
  "gemini-flash-latest",
  "gemini-pro",
];

let _resolvedModel = null;

export async function getGeminiModel() {
  if (_resolvedModel) return _resolvedModel;

  for (const name of MODEL_PRIORITY) {
    try {
      const candidate = genAI.getGenerativeModel({ model: name });
      // Lightweight probe — generate 1 token to confirm the model is accessible
      await candidate.generateContent("ping");
      _resolvedModel = candidate;
      console.log(`[Gemini] Using model: ${name}`);
      return _resolvedModel;
    } catch {
      console.warn(`[Gemini] Model ${name} unavailable, trying next…`);
    }
  }

  throw new Error(
    "No Gemini model is accessible with this API key. Check GEMINI_API_KEY and model availability."
  );
}

// Convenience: returns a model immediately using the first name in the list.
// Cheaper than the probing version — use this where you already handle errors.
export function getGeminiModelSync(name = "gemini-flash-latest") {
  return genAI.getGenerativeModel({ model: name });
}
