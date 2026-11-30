import { isNonBlankString } from "../../shared/http.js";

const MAX_SKILLS = 50;

export function validateCareerRequest(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  const value = {};
  for (const [field, max] of [["targetRole", 100], ["experienceLevel", 50], ["location", 100]]) {
    if (!isNonBlankString(body[field])) return { ok: false, error: `${field} must be a non-empty string.` };
    if (body[field].trim().length > max) return { ok: false, error: `${field} must be at most ${max} characters.` };
    value[field] = body[field].trim();
  }

  // currentSkills: an array of strings. An empty array is allowed and means "beginner".
  if (!Array.isArray(body.currentSkills)) return { ok: false, error: "currentSkills must be an array of strings." };
  if (body.currentSkills.length > MAX_SKILLS) return { ok: false, error: `currentSkills can have at most ${MAX_SKILLS} items.` };
  if (!body.currentSkills.every((s) => typeof s === "string")) {
    return { ok: false, error: "currentSkills must be an array of strings." };
  }
  value.currentSkills = body.currentSkills.map((s) => s.trim()).filter(Boolean);
  if (value.currentSkills.some((s) => s.length > 60)) return { ok: false, error: "Each skill must be at most 60 characters." };

  // Bonus: weeksAvailable adapts the roadmap length. Validated before use; defaults to 4.
  value.weeksAvailable = 4;
  if (body.weeksAvailable !== undefined) {
    const w = body.weeksAvailable;
    if (!Number.isInteger(w) || w < 1 || w > 52) {
      return { ok: false, error: "weeksAvailable must be a whole number from 1 to 52." };
    }
    value.weeksAvailable = w;
  }
  return { ok: true, value };
}
