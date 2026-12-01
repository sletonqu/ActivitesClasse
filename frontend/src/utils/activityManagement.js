import { ACTIVITY_REGISTRY } from "../activities/registry";

export const ACTIVITY_FILES = ACTIVITY_REGISTRY.map((entry) => entry.jsFile);

const DEFAULT_ACTIVITY_CONTENT_BY_FILE = Object.fromEntries(
  ACTIVITY_REGISTRY.map((entry) => [entry.jsFile, entry.defaultContent])
);

export function getDefaultActivityContentText(jsFile) {
  const defaultContent = DEFAULT_ACTIVITY_CONTENT_BY_FILE[jsFile];
  return JSON.stringify(defaultContent || {}, null, 2);
}

export function normalizeActivityContentForEditor(content) {
  if (content === null || content === undefined || content === "") {
    return "{}";
  }

  if (typeof content === "string") {
    try {
      return JSON.stringify(JSON.parse(content), null, 2);
    } catch {
      return content;
    }
  }

  try {
    return JSON.stringify(content, null, 2);
  } catch {
    return "{}";
  }
}
