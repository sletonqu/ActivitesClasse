import { describe, expect, it, vi } from "vitest";
import useActivityLifecycle, { computeActivityLifecycleState } from "./useActivityLifecycle";

const student = { id: 1, firstname: "Alice", name: "Dupont" };

describe("computeActivityLifecycleState - Contrat des 3 modes (AGENTS.md)", () => {
  it("Mode Démo (!student) : niveaux et Recommencer toujours actifs (sauf chargement)", () => {
    const idle = computeActivityLifecycleState({
      student: null,
      isLevelStarted: false,
      finished: false,
    });
    expect(idle.mode).toBe("demo");
    expect(idle.isDemoMode).toBe(true);
    expect(idle.isFocusMode).toBe(false);
    expect(idle.isGroupStudentMode).toBe(false);
    expect(idle.isLevelLocked).toBe(false);
    expect(idle.isRestartDisabled).toBe(false);

    const running = computeActivityLifecycleState({
      student: null,
      isLevelStarted: true,
      finished: false,
    });
    expect(running.isLevelLocked).toBe(false);
    expect(running.isRestartDisabled).toBe(false);

    const loading = computeActivityLifecycleState({
      student: null,
      loading: true,
    });
    expect(loading.isRestartDisabled).toBe(true);
  });

  it("Mode Élève Groupe (student && !isFocusedMode) : niveaux verrouillés dès le 1er geste et à la fin, Recommencer actif uniquement si allStudentsCompleted", () => {
    const beforeStart = computeActivityLifecycleState({
      student,
      isFocusedMode: false,
      allStudentsCompleted: false,
      isLevelStarted: false,
      finished: false,
    });
    expect(beforeStart.mode).toBe("group");
    expect(beforeStart.isGroupStudentMode).toBe(true);
    expect(beforeStart.isLevelLocked).toBe(false);
    expect(beforeStart.isRestartDisabled).toBe(true);

    const inProgress = computeActivityLifecycleState({
      student,
      isFocusedMode: false,
      allStudentsCompleted: false,
      isLevelStarted: true,
      finished: false,
    });
    expect(inProgress.isLevelLocked).toBe(true);
    expect(inProgress.isRestartDisabled).toBe(true);

    const finishedWaiting = computeActivityLifecycleState({
      student,
      isFocusedMode: false,
      allStudentsCompleted: false,
      isLevelStarted: true,
      finished: true,
    });
    expect(finishedWaiting.isLevelLocked).toBe(true);
    expect(finishedWaiting.isRestartDisabled).toBe(true);
    expect(finishedWaiting.restartTitle).toBe("En attente que tous les élèves terminent...");

    const allDone = computeActivityLifecycleState({
      student,
      isFocusedMode: false,
      allStudentsCompleted: true,
      isLevelStarted: true,
      finished: true,
    });
    expect(allDone.isLevelLocked).toBe(true);
    expect(allDone.isRestartDisabled).toBe(false);
    expect(allDone.restartTitle).toBe("Recommencer et réinitialiser la liste des élèves");
  });

  it("Mode Focus (student && isFocusedMode) : niveaux et Recommencer verrouillés pendant le jeu, réactivés à la fin (finished)", () => {
    const beforeStart = computeActivityLifecycleState({
      student,
      isFocusedMode: true,
      isLevelStarted: false,
      finished: false,
      defaultRestartTitle: "Recommencer avec d'autres phrases",
    });
    expect(beforeStart.mode).toBe("focus");
    expect(beforeStart.isFocusMode).toBe(true);
    expect(beforeStart.isLevelLocked).toBe(false);
    expect(beforeStart.isRestartDisabled).toBe(true);

    const inProgress = computeActivityLifecycleState({
      student,
      isFocusedMode: true,
      isLevelStarted: true,
      finished: false,
    });
    expect(inProgress.isLevelLocked).toBe(true);
    expect(inProgress.isRestartDisabled).toBe(true);

    const finishedFocus = computeActivityLifecycleState({
      student,
      isFocusedMode: true,
      isLevelStarted: true,
      finished: true,
      defaultRestartTitle: "Recommencer avec d'autres phrases",
    });
    expect(finishedFocus.isLevelLocked).toBe(false);
    expect(finishedFocus.isRestartDisabled).toBe(false);
    expect(finishedFocus.restartTitle).toBe("Recommencer avec d'autres phrases");
  });
});

describe("useActivityLifecycle - runRestart", () => {
  it("bloque le redémarrage quand isRestartDisabled est vrai", () => {
    const onResetRound = vi.fn();
    const onLocalRestart = vi.fn();
    const { runRestart } = useActivityLifecycle({
      student,
      isFocusedMode: true,
      finished: false,
      onResetStudentRound: onResetRound,
    });

    expect(runRestart(onLocalRestart)).toBe(false);
    expect(onResetRound).not.toHaveBeenCalled();
    expect(onLocalRestart).not.toHaveBeenCalled();
  });

  it("appelle handleRoundRestart en priorité quand allStudentsCompleted est vrai", () => {
    const onResetRound = vi.fn(() => true);
    const onLocalRestart = vi.fn();
    const { runRestart } = useActivityLifecycle({
      student,
      isFocusedMode: false,
      allStudentsCompleted: true,
      finished: true,
      onResetStudentRound: onResetRound,
    });

    expect(runRestart(onLocalRestart)).toBe(true);
    expect(onResetRound).toHaveBeenCalledTimes(1);
    expect(onLocalRestart).not.toHaveBeenCalled();
  });

  it("exécute le redémarrage local en Mode Focus terminé ou en Mode Démo", () => {
    const onResetRound = vi.fn();
    const onLocalRestart = vi.fn();
    const { runRestart } = useActivityLifecycle({
      student,
      isFocusedMode: true,
      allStudentsCompleted: false,
      finished: true,
      onResetStudentRound: onResetRound,
    });

    expect(runRestart(onLocalRestart)).toBe(true);
    expect(onResetRound).not.toHaveBeenCalled();
    expect(onLocalRestart).toHaveBeenCalledTimes(1);
  });
});
