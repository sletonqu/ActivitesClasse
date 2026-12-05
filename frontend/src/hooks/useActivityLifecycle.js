import { handleRoundRestart } from "../utils/activityUtils";

/**
 * Calcule de manière pure les règles de verrouillage des boutons (niveaux, Recommencer)
 * selon les 3 modes d'exécution documentés dans AGENTS.md :
 * - Mode Démo (!student) : niveaux et Recommencer toujours actifs (sauf chargement).
 * - Mode Élève Groupe (student && !isFocusedMode) :
 *     - niveaux verrouillés dès isLevelStarted ou finished ;
 *     - Recommencer verrouillé tant que !allStudentsCompleted.
 * - Mode Focus (student && isFocusedMode) :
 *     - niveaux verrouillés pendant le déroulement (isLevelStarted && !finished),
 *       réactivés en fin d'activité (finished) ;
 *     - Recommencer verrouillé tant que !finished, réactivé en fin d'activité.
 */
export function computeActivityLifecycleState({
  student = null,
  isFocusedMode = false,
  allStudentsCompleted = false,
  isLevelStarted = false,
  finished = false,
  loading = false,
  defaultRestartTitle = "Recommencer",
} = {}) {
  const isDemoMode = !student;
  const isFocusMode = Boolean(student) && Boolean(isFocusedMode);
  const isGroupStudentMode = Boolean(student) && !isFocusMode;
  const mode = isDemoMode ? "demo" : isFocusMode ? "focus" : "group";

  const isLevelLocked = isDemoMode
    ? false
    : isGroupStudentMode
      ? Boolean(isLevelStarted) || Boolean(finished)
      : Boolean(isLevelStarted) && !Boolean(finished);

  let isRestartDisabled = false;
  if (loading) {
    isRestartDisabled = true;
  } else if (isDemoMode) {
    isRestartDisabled = false;
  } else if (isGroupStudentMode) {
    isRestartDisabled = !allStudentsCompleted;
  } else if (isFocusMode) {
    isRestartDisabled = !finished;
  }

  const restartTitle =
    isGroupStudentMode && finished && !allStudentsCompleted
      ? "En attente que tous les élèves terminent..."
      : isGroupStudentMode && allStudentsCompleted
        ? "Recommencer et réinitialiser la liste des élèves"
        : defaultRestartTitle;

  return {
    mode,
    isDemoMode,
    isFocusMode,
    isGroupStudentMode,
    isLevelLocked,
    isRestartDisabled,
    restartTitle,
  };
}

export default function useActivityLifecycle({
  student = null,
  isFocusedMode = false,
  allStudentsCompleted = false,
  onResetStudentRound = null,
  isLevelStarted = false,
  finished = false,
  loading = false,
  defaultRestartTitle = "Recommencer",
} = {}) {
  const state = computeActivityLifecycleState({
    student,
    isFocusedMode,
    allStudentsCompleted,
    isLevelStarted,
    finished,
    loading,
    defaultRestartTitle,
  });

  const runRestart = (onLocalRestart) => {
    if (state.isRestartDisabled) {
      return false;
    }

    if (handleRoundRestart(allStudentsCompleted, onResetStudentRound)) {
      return true;
    }

    if (typeof onLocalRestart === "function") {
      onLocalRestart();
    }

    return true;
  };

  return {
    ...state,
    runRestart,
  };
}
