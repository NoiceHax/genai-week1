// Validate the request BEFORE any (paid) model call. Returns { ok, value } or { ok, error }.
export const ALLOWED_TONES = ["professional", "friendly", "apologetic"];

const MAX_NAME = 100;
const MAX_COMPLAINT = 2000;

function cleanString(value) {
  return typeof value === "string" ? value.trim() : null;
}

export function validateSupportRequest(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const customerName = cleanString(body.customerName);
  const complaint = cleanString(body.complaint);
  const tone = cleanString(body.tone);

  if (!customerName) return { ok: false, error: "customerName must be a non-empty string." };
  if (customerName.length > MAX_NAME) {
    return { ok: false, error: `customerName must be at most ${MAX_NAME} characters.` };
  }
  if (!complaint) return { ok: false, error: "complaint must be a non-empty string." };
  if (complaint.length > MAX_COMPLAINT) {
    return { ok: false, error: `complaint must be at most ${MAX_COMPLAINT} characters.` };
  }
  if (!tone) return { ok: false, error: "tone must be a non-empty string." };

  const normalisedTone = tone.toLowerCase();
  if (!ALLOWED_TONES.includes(normalisedTone)) {
    return { ok: false, error: `tone must be one of: ${ALLOWED_TONES.join(", ")}.` };
  }

  return { ok: true, value: { customerName, complaint, tone: normalisedTone } };
}
