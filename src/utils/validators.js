const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const UNSAFE_URL_CHARS = /[\s\u0000-\u001F\u007F]/;

const isHttpUrl = (value) => {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (UNSAFE_URL_CHARS.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const isObjectId = (value) =>
  typeof value === "string" && OBJECT_ID_REGEX.test(value);

const toFiniteNumber = (value) => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }
  return null;
};

module.exports = { isHttpUrl, isObjectId, toFiniteNumber };
