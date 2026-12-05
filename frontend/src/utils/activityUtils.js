export function parsePositiveInt(value, fallback) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}

export function parseIntWithFallback(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.trunc(parsed);
}

export function parseActivityContent(rawContent) {
  if (!rawContent) {
    return {};
  }

  if (typeof rawContent === "string") {
    try {
      return JSON.parse(rawContent);
    } catch {
      return {};
    }
  }

  return typeof rawContent === "object" ? rawContent : {};
}

export function getSafeDisplayText(value, fallback = "") {
  const text = String(value ?? "").trim();
  if (!text || text.includes("�")) {
    return fallback;
  }
  return text;
}

export function formatNumberWithThousandsSpace(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return String(value ?? "");
  }

  return Math.trunc(numericValue)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function randomRotation(minDegrees = -10, maxDegrees = 10) {
  const safeMin = Math.min(minDegrees, maxDegrees);
  const safeMax = Math.max(minDegrees, maxDegrees);
  const rotationRange = safeMax - safeMin;

  return Math.round((Math.random() * rotationRange + safeMin) * 10) / 10;
}

export function shuffleArray(array) {
  if (!Array.isArray(array)) {
    return [];
  }

  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeMinMaxRange(
  source,
  fallback,
  { defaultMin = 1, defaultMax = 99 } = {}
) {
  const safeSource = source && typeof source === "object" ? source : {};
  const safeFallback = fallback && typeof fallback === "object" ? fallback : {};

  const fallbackMin = parseIntWithFallback(safeFallback.min, defaultMin);
  const fallbackMax = parseIntWithFallback(safeFallback.max, defaultMax);

  let min = parseIntWithFallback(safeSource.min, fallbackMin);
  let max = parseIntWithFallback(safeSource.max, fallbackMax);

  if (min > max) {
    [min, max] = [max, min];
  }

  return { min, max };
}

export function getConfiguredLevelKeys(rawLevels, allowedLevelKeys = []) {
  if (!rawLevels || typeof rawLevels !== "object") {
    return allowedLevelKeys;
  }

  const keys = allowedLevelKeys.filter((levelKey) => {
    const rule = rawLevels[levelKey];
    return rule && typeof rule === "object";
  });

  return keys.length > 0 ? keys : allowedLevelKeys;
}

export function buildConfiguredLevels(rawLevels, defaultLevels, normalizeRule) {
  const safeRawLevels = rawLevels && typeof rawLevels === "object" ? rawLevels : {};
  const result = {};

  for (const [levelKey, fallbackRule] of Object.entries(defaultLevels || {})) {
    result[levelKey] = normalizeRule(safeRawLevels[levelKey], fallbackRule, levelKey);
  }

  return result;
}

export function handleRoundRestart(allStudentsCompleted, onResetStudentRound) {
  if (allStudentsCompleted && typeof onResetStudentRound === "function") {
    const shouldStopLocalRestart = onResetStudentRound();
    return shouldStopLocalRestart !== false;
  }

  return false;
}
