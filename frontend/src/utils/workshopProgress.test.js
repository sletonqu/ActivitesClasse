import { describe, expect, it } from "vitest";
import {
  computeStudentWorkshopProgress,
  computeWorkshopGroupSummary,
  filterAndSortWorkshopRows,
  filterResultsByPeriod,
  formatAttemptTime,
  formatScoreValue,
  getCompactLevelLabel,
  getFullLevelLabel,
  getWorkshopScoreBadgeClasses,
} from "./workshopProgress";

describe("workshopProgress", () => {
  const now = new Date(2026, 4, 15, 14, 30, 0).getTime();
  const todayMorning = new Date(2026, 4, 15, 9, 15, 0).toISOString();
  const todayAfternoon = new Date(2026, 4, 15, 14, 25, 0).toISOString();
  const yesterday = new Date(2026, 4, 14, 16, 0, 0).toISOString();

  it("filtre correctement les résultats selon la période (today, session, all)", () => {
    const results = [
      { id: 1, student_id: 1, score: 10, completed_at: yesterday },
      { id: 2, student_id: 1, score: 14, completed_at: todayMorning },
      { id: 3, student_id: 1, score: 18, completed_at: todayAfternoon },
    ];

    const sessionStartMs = new Date(2026, 4, 15, 14, 0, 0).getTime();

    expect(filterResultsByPeriod(results, "today", { nowMs: now }).map((r) => r.id)).toEqual([2, 3]);
    expect(
      filterResultsByPeriod(results, "session", { sessionStartMs, nowMs: now }).map((r) => r.id)
    ).toEqual([3]);
    expect(filterResultsByPeriod(results, "all", { nowMs: now }).map((r) => r.id)).toEqual([1, 2, 3]);
  });

  it("calcule la progression, le meilleur score et la tendance chronologique d'un élève", () => {
    const progress = computeStudentWorkshopProgress(
      [
        { id: 12, score: 18, completed_at: todayAfternoon },
        { id: 10, score: 12, completed_at: todayMorning },
      ],
      4
    );

    expect(progress.status).toBe("completed");
    expect(progress.attemptCount).toBe(2);
    expect(progress.attempts.map((a) => a.id)).toEqual([10, 12]);
    expect(progress.firstScore).toBe(12);
    expect(progress.latestScore).toBe(18);
    expect(progress.bestScore).toBe(18);
    expect(progress.averageScore).toBe(15);
    expect(progress.trend).toEqual({ delta: 6, direction: "up" });
    expect(progress.historicalAttemptCount).toBe(4);
  });

  it("renvoie le statut en attente sans tendance lorsqu'il n'y a aucun essai", () => {
    const progress = computeStudentWorkshopProgress([], 2);

    expect(progress.status).toBe("waiting");
    expect(progress.attemptCount).toBe(0);
    expect(progress.latestScore).toBeNull();
    expect(progress.trend).toBeNull();
    expect(progress.historicalAttemptCount).toBe(2);
  });

  it("résout les labels complets et compacts de niveau", () => {
    const content = {
      levels: {
        level1: { label: "Niveau 1 - Facile" },
        expert: { label: "Expert avancé" },
      },
    };

    expect(getFullLevelLabel({ activity_level: "level1" }, content)).toBe("Niveau 1 - Facile");
    expect(getCompactLevelLabel({ activity_level: "level1" }, content)).toBe("N1");
    expect(getCompactLevelLabel({ activity_level: "expert" }, content)).toBe("Expert …");
    expect(getCompactLevelLabel({ activity_level_label: "CE1" }, content)).toBe("CE1");
  });

  it("calcule la synthèse globale du groupe (terminés, en attente, pourcentage et moyenne)", () => {
    const summary = computeWorkshopGroupSummary([
      {
        progress: { status: "completed", attemptCount: 3, latestScore: 18 },
      },
      {
        progress: { status: "completed", attemptCount: 1, latestScore: 14 },
      },
      {
        progress: { status: "waiting", attemptCount: 0, latestScore: null },
      },
      {
        progress: { status: "waiting", attemptCount: 0, latestScore: null },
      },
    ]);

    expect(summary).toEqual({
      totalStudents: 4,
      completedStudents: 2,
      waitingStudents: 2,
      completionPercent: 50,
      totalAttempts: 4,
      averageScore: 16,
    });
  });

  it("filtre par statut et trie correctement les lignes d'élèves", () => {
    const rows = [
      {
        student: { id: 1, firstname: "Alice", name: "Dupont" },
        progress: { status: "completed", latestScore: 18, latestCompletedAt: todayMorning },
      },
      {
        student: { id: 2, firstname: "Bob", name: "Martin" },
        progress: { status: "waiting", latestScore: null, latestCompletedAt: null },
      },
      {
        student: { id: 3, firstname: "Chloé", name: "Durand" },
        progress: { status: "completed", latestScore: 11, latestCompletedAt: todayAfternoon },
      },
    ];

    expect(
      filterAndSortWorkshopRows(rows, { statusFilter: "waiting" }).map((r) => r.student.id)
    ).toEqual([2]);

    expect(
      filterAndSortWorkshopRows(rows, { statusFilter: "all", sortMode: "waiting_first" }).map(
        (r) => r.student.id
      )
    ).toEqual([2, 1, 3]);

    expect(
      filterAndSortWorkshopRows(rows, { statusFilter: "all", sortMode: "score_asc" }).map(
        (r) => r.student.id
      )
    ).toEqual([3, 1, 2]);

    expect(
      filterAndSortWorkshopRows(rows, { statusFilter: "all", sortMode: "completed_first" }).map(
        (r) => r.student.id
      )
    ).toEqual([3, 1, 2]);
  });

  it("formate correctement les scores, couleurs et horaires", () => {
    expect(formatScoreValue(15.5)).toBe("15,5");
    expect(formatScoreValue(18)).toBe("18");
    expect(formatScoreValue(null)).toBe("-");
    expect(getWorkshopScoreBadgeClasses(18)).toContain("emerald");
    expect(getWorkshopScoreBadgeClasses(13)).toContain("amber");
    expect(getWorkshopScoreBadgeClasses(8)).toContain("rose");
    expect(formatAttemptTime(todayAfternoon)).toBe("14h25");
    expect(formatAttemptTime(todayAfternoon, { includeDate: true })).toBe("15/05 14h25");
  });
});
