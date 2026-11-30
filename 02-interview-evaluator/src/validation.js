import { isNonBlankString } from "../../shared/http.js";

const LIMITS = { topic: 100, difficulty: 50, question: 1000, candidateAnswer: 4000, referenceAnswer: 4000 };

// Four required non-empty strings; referenceAnswer is optional (bonus) but must be non-blank if sent.
export function validateEvaluateRequest(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  const value = {};
  for (const field of ["topic", "difficulty", "question", "candidateAnswer"]) {
    if (!isNonBlankString(body[field])) return { ok: false, error: `${field} must be a non-empty string.` };
    value[field] = body[field].trim();
  }
  if (body.referenceAnswer !== undefined && body.referenceAnswer !== null) {
    if (!isNonBlankString(body.referenceAnswer)) {
      return { ok: false, error: "referenceAnswer, if provided, must be a non-empty string." };
    }
    value.referenceAnswer = body.referenceAnswer.trim();
  }
  for (const [field, max] of Object.entries(LIMITS)) {
    if (value[field] && value[field].length > max) return { ok: false, error: `${field} must be at most ${max} characters.` };
  }
  return { ok: true, value };
}
