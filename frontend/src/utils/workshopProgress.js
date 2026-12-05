import { parseActivityContent } from "./activityUtils";

export const MAX_VISIBLE_WORKSHOP_ATTEMPTS = 5;

export function parseResultTimestamp(completedAt) {
  if (!completedAt) return null;
  const parsed = new Date(completedAt).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

export function isSameLocalDay(timestampMs, referenceMs) {
  if (!Number.isFinite(timestampMs) || !Number.isFinite(referenceMs)) {
    return false;
  }

  const left = new Date(timestampMs);
  const right = new Date(referenceMs);

  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

export function filterResultsByPeriod(
  results = [],
  period = "today",
  { sessionStartMs = 0, nowMs = Date.now() } = {}
) {
  if (!Array.isArray(results) || results.length === 0) {
    return [];
  }

  if (period === "all") {
    return [...results];
  }

  return results.filter((result) => {
    const timestamp = parseResultTimestamp(result?.completed_at);
    if (timestamp === null) {
      return false;
    }

    if (period === "session") {
      return timestamp >= sessionStartMs;
    }

    return isSameLocalDay(timestamp, nowMs);
  });
}

export function sortAttemptsChronologically(attempts = []) {
  return [...attempts].sort((a, b) => {
    const timeA = parseResultTimestamp(a?.completed_at) ?? 0;
    const timeB = parseResultTimestamp(b?.completed_at) ?? 0;
    if (timeA !== timeB) {
      return timeA - timeB;
    }
    return (Number(a?.id) || 0) - (Number(b?.id) || 0);
  });
}

export function getFullLevelLabel(result, activityContent = null) {
  if (!result) return "";

  const explicitLabel = String(result.activity_level_label || "").trim();
  if (explicitLabel) {
    return explicitLabel;
  }

  const levelKey = String(result.activity_level || "").trim();
  if (!levelKey) {
    return "";
  }

  const parsedContent = parseActivityContent(activityContent);
  const configuredLabel = String(parsedContent?.levels?.[levelKey]?.label || "").trim();
  return configuredLabel || levelKey;
}

export function getCompactLevelLabel(result, activityContent = null) {
  const fullLabel = getFullLevelLabel(result, activityContent);
  if (!fullLabel) return "";

  const niveauMatch = fullLabel.match(/^niveau\s*(\d+)/i);
  if (niveauMatch) {
    return `N${niveauMatch[1]}`;
  }

  const levelKeyMatch = String(result?.activity_level || "")
    .trim()
    .match(/^(?:level|niveau|niv)[_-]?(\d+)$/i);
  if (levelKeyMatch && fullLabel.length > 8) {
    return `N${levelKeyMatch[1]}`;
  }

  if (fullLabel.length <= 8) {
    return fullLabel;
  }

  return `${fullLabel.slice(0, 7)}…`;
}

export function getWorkshopScoreBadgeClasses(score) {
  const numericScore = Number(score);
  if (score === null || score === undefined || score === "" || Number.isNaN(numericScore)) {
    return "border-slate-200 bg-slate-50 text-slate-600";
  }
  if (numericScore > 15) {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (numericScore > 10) {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }
  return "border-rose-200 bg-rose-50 text-rose-700";
}

export function formatScoreValue(score) {
  const numericScore = Number(score);
  if (score === null || score === undefined || score === "" || Number.isNaN(numericScore)) {
    return "-";
  }
  const rounded = Math.round(numericScore * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(".", ",");
}

export function formatAttemptTime(completedAt, { includeDate = false } = {}) {
  const timestamp = parseResultTimestamp(completedAt);
  if (timestamp === null) {
    return "";
  }

  const date = new Date(timestamp);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  if (!includeDate) {
    return `${hours}h${minutes}`;
  }

  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month} ${hours}h${minutes}`;
}

export function computeStudentWorkshopProgress(periodResults = [], totalHistoricalCount = 0) {
  const attempts = sortAttemptsChronologically(periodResults);
  const attemptCount = attempts.length;
  const numericScores = attempts
    .map((item) => Number(item?.score))
    .filter((value) => Number.isFinite(value));

  const firstScore = numericScores.length > 0 ? numericScores[0] : null;
  const latestScore = numericScores.length > 0 ? numericScores[numericScores.length - 1] : null;
  const bestScore = numericScores.length > 0 ? Math.max(...numericScores) : null;
  const averageScore =
    numericScores.length > 0
      ? Math.round((numericScores.reduce((sum, val) => sum + val, 0) / numericScores.length) * 10) / 10
      : null;

  let trend = null;
  if (numericScores.length >= 2) {
    const delta = Math.round((latestScore - firstScore) * 10) / 10;
    trend = {
      delta,
      direction: delta > 0 ? "up" : delta < 0 ? "down" : "flat",
    };
  }

  const latestAttempt = attemptCount > 0 ? attempts[attemptCount - 1] : null;

  return {
    attempts,
    attemptCount,
    status: attemptCount > 0 ? "completed" : "waiting",
    firstScore,
    latestScore,
    bestScore,
    averageScore,
    trend,
    latestCompletedAt: latestAttempt?.completed_at || null,
    historicalAttemptCount: Math.max(Number(totalHistoricalCount) || 0, attemptCount),
  };
}

export function computeWorkshopGroupSummary(studentEntries = []) {
  const totalStudents = studentEntries.length;
  let completedStudents = 0;
  let totalAttempts = 0;
  const latestScores = [];

  studentEntries.forEach((entry) => {
    const progress = entry?.progress;
    if (!progress) return;

    totalAttempts += progress.attemptCount || 0;
    if (progress.status === "completed") {
      completedStudents += 1;
      if (progress.latestScore !== null && Number.isFinite(progress.latestScore)) {
        latestScores.push(progress.latestScore);
      }
    }
  });

  const waitingStudents = Math.max(0, totalStudents - completedStudents);
  const completionPercent =
    totalStudents > 0 ? Math.round((completedStudents / totalStudents) * 100) : 0;
  const averageScore =
    latestScores.length > 0
      ? Math.round((latestScores.reduce((sum, val) => sum + val, 0) / latestScores.length) * 10) / 10
      : null;

  return {
    totalStudents,
    completedStudents,
    waitingStudents,
    completionPercent,
    totalAttempts,
    averageScore,
  };
}

export function filterAndSortWorkshopRows(
  rows = [],
  { statusFilter = "all", sortMode = "default" } = {}
) {
  const filtered = rows.filter((row) => {
    if (statusFilter === "all") return true;
    return row?.progress?.status === statusFilter;
  });

  if (sortMode === "default") {
    return filtered;
  }

  return [...filtered].sort((rowA, rowB) => {
    const progressA = rowA?.progress;
    const progressB = rowB?.progress;

    if (sortMode === "waiting_first") {
      const rankA = progressA?.status === "waiting" ? 0 : 1;
      const rankB = progressB?.status === "waiting" ? 0 : 1;
      if (rankA !== rankB) return rankA - rankB;
    } else if (sortMode === "completed_first") {
      const rankA = progressA?.status === "completed" ? 0 : 1;
      const rankB = progressB?.status === "completed" ? 0 : 1;
      if (rankA !== rankB) return rankA - rankB;
      const timeA = parseResultTimestamp(progressA?.latestCompletedAt) ?? 0;
      const timeB = parseResultTimestamp(progressB?.latestCompletedAt) ?? 0;
      if (timeA !== timeB) return timeB - timeA;
    } else if (sortMode === "score_asc" || sortMode === "score_desc") {
      const hasScoreA = progressA?.latestScore !== null && Number.isFinite(progressA?.latestScore);
      const hasScoreB = progressB?.latestScore !== null && Number.isFinite(progressB?.latestScore);
      if (hasScoreA !== hasScoreB) {
        return hasScoreA ? -1 : 1;
      }
      if (hasScoreA && hasScoreB && progressA.latestScore !== progressB.latestScore) {
        return sortMode === "score_asc"
          ? progressA.latestScore - progressB.latestScore
          : progressB.latestScore - progressA.latestScore;
      }
    }

    const left = `${rowA?.student?.firstname || ""} ${rowA?.student?.name || ""}`.trim().toLowerCase();
    const right = `${rowB?.student?.firstname || ""} ${rowB?.student?.name || ""}`.trim().toLowerCase();
    return left.localeCompare(right, "fr");
  });
}
