import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import ConfirmModal from "../components/ConfirmModal";
import useConfirm from "../hooks/useConfirm";
import { API_URL } from "../config/api";
import {
  fetchGroupsByClass,
  fetchResults,
  fetchStudents,
  loadActivitiesIntoState,
  loadClassesIntoState,
} from "../utils/dataLoaders";
import { getActiveSkillDescription } from "../utils/activitySkills";
import { parseActivityContent } from "../utils/activityUtils";
import {
  getActivityDiscipline,
  getDisciplineLabel,
  getDisciplineStyles,
  sortActivityColumns,
} from "../utils/activityDiscipline";
import {
  DEFAULT_GROUP_COLOR,
  getGroupBadgeStyle,
  getGroupRowBg,
} from "../utils/groupColors";

const VIEW_BACKGROUND_ICON = `${import.meta.env.BASE_URL}images/favicon_io/favicon.png`;

const ResultsView = () => {
  const location = useLocation();
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [students, setStudents] = useState([]);
  const [groups, setGroups] = useState([]);
  const [activities, setActivities] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedResult, setSelectedResult] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [studentSortMode, setStudentSortMode] = useState("name");
  const [deletingResultId, setDeletingResultId] = useState(null);
  const [modalErrorMessage, setModalErrorMessage] = useState("");

  const { confirmAction, confirmModalState } = useConfirm();
  const [pinnedStudentId, setPinnedStudentId] = useState(null);
  const [pinnedActivityId, setPinnedActivityId] = useState(null);
  const tableScrollRef = useRef(null);
  const [tableScrollEdges, setTableScrollEdges] = useState({ left: false, right: false });

  // Couleurs de groupe gérées via utils/groupColors

  // Charger les classes et activités au démarrage
  useEffect(() => {
    loadClassesIntoState(setClasses);
    loadActivitiesIntoState(setActivities);
  }, []);

  useEffect(() => {
    const requestedClassId = new URLSearchParams(location.search).get("selectedClassId");
    if (
      requestedClassId
      && classes.some((cls) => String(cls.id) === requestedClassId)
    ) {
      setSelectedClassId(requestedClassId);
    }
  }, [classes, location.search]);

  // Charger les données de la classe sélectionnée
  useEffect(() => {
    if (!selectedClassId) {
      setStudents([]);
      setGroups([]);
      setResults([]);
      return;
    }

    const loadClassData = async () => {
      setLoading(true);
      try {
        const [studentsData, resultsData, groupsData] = await Promise.all([
          fetchStudents(),
          fetchResults({ classId: selectedClassId, includeGameState: false }),
          fetchGroupsByClass(selectedClassId),
        ]);

        const classStudents = studentsData.filter(
          (s) => String(s.class_id) === String(selectedClassId)
        );
        const classResults = resultsData.filter((r) =>
          classStudents.some((s) => String(s.id) === String(r.student_id))
        );

        setStudents(classStudents);
        setGroups(groupsData);
        setResults(classResults);
      } catch (error) {
        console.error("Erreur lors du chargement des données:", error);
      } finally {
        setLoading(false);
      }
    };

    loadClassData();
  }, [selectedClassId]);

  // Récupérer la moyenne des résultats pour une cellule
  const getAverageScore = (studentId, activityId, levelKey) => {
    const cellResults = results.filter(
      (r) =>
        String(r.student_id) === String(studentId) &&
        String(r.activity_id) === String(activityId) &&
        (levelKey ? String(r.activity_level) === String(levelKey) : !r.activity_level)
    );

    if (cellResults.length === 0) return null;

    const totalScore = cellResults.reduce((sum, r) => {
      const score = Number(r.score);
      return sum + (Number.isNaN(score) ? 0 : score);
    }, 0);

    return Math.round((totalScore / cellResults.length) * 100) / 100;
  };

  // Récupérer la couleur selon le score
  const getScoreColor = (score) => {
    if (score === null) return "";
    if (score > 15) return "text-green-600 bg-green-50";
    if (score > 10) return "text-orange-600 bg-orange-50";
    return "text-red-600 bg-red-50";
  };

  // Récupérer la couleur associée au groupe
  const getGroupColor = (groupId) => {
    if (!groupId) return null;
    const group = groups.find((g) => String(g.id) === String(groupId));
    return group?.color || DEFAULT_GROUP_COLOR;
  };

  const getGroupName = (groupId) => {
    if (!groupId) return "";
    return groups.find((group) => String(group.id) === String(groupId))?.name || "";
  };

  const sortedStudents = useMemo(() => {
    const sortableStudents = [...students];

    sortableStudents.sort((studentA, studentB) => {
      if (studentSortMode === "group") {
        const groupNameA = getGroupName(studentA.group_id).toLocaleLowerCase("fr-FR");
        const groupNameB = getGroupName(studentB.group_id).toLocaleLowerCase("fr-FR");
        const groupComparison = groupNameA.localeCompare(groupNameB, "fr", { sensitivity: "base" });

        if (groupComparison !== 0) {
          return groupComparison;
        }
      }

      const lastNameComparison = String(studentA.name || "").localeCompare(String(studentB.name || ""), "fr", {
        sensitivity: "base",
      });

      if (lastNameComparison !== 0) {
        return lastNameComparison;
      }

      return String(studentA.firstname || "").localeCompare(String(studentB.firstname || ""), "fr", {
        sensitivity: "base",
      });
    });

    return sortableStudents;
  }, [groups, studentSortMode, students]);

  const visibleStudents = pinnedStudentId
    ? sortedStudents.filter((student) => String(student.id) === pinnedStudentId)
    : sortedStudents;

  // Structurer les colonnes d'activités avec leurs niveaux, triées par discipline puis par ordre alphabétique
  const activityColumns = useMemo(() => {
    const cols = activities.map((activity) => {
      const activityResults = results.filter(
        (r) => String(r.activity_id) === String(activity.id)
      );

      const hasLevels = activityResults.some((r) => r.activity_level);
      const levels = hasLevels
        ? Array.from(new Set(activityResults.map((r) => r.activity_level).filter(Boolean)))
            .sort()
        : [];

      return {
        activity,
        content: parseActivityContent(activity.content),
        levels: levels.length > 0 ? levels : [null],
      };
    });

    return sortActivityColumns(cols);
  }, [activities, results]);

  const visibleActivityColumns = pinnedActivityId
    ? activityColumns.filter((col) => String(col.activity.id) === String(pinnedActivityId))
    : activityColumns;

  useEffect(() => {
    const scrollContainer = tableScrollRef.current;
    if (!scrollContainer) return undefined;

    const updateScrollEdges = () => {
      const hasHorizontalOverflow = scrollContainer.scrollWidth > scrollContainer.clientWidth + 1;
      setTableScrollEdges({
        left: scrollContainer.scrollLeft > 1,
        right:
          hasHorizontalOverflow &&
          scrollContainer.scrollLeft + scrollContainer.clientWidth < scrollContainer.scrollWidth - 1,
      });
    };

    updateScrollEdges();
    scrollContainer.addEventListener("scroll", updateScrollEdges, { passive: true });
    window.addEventListener("resize", updateScrollEdges);

    return () => {
      scrollContainer.removeEventListener("scroll", updateScrollEdges);
      window.removeEventListener("resize", updateScrollEdges);
    };
  }, [visibleActivityColumns, visibleStudents]);

  const scrollResultsTable = (direction) => {
    const scrollContainer = tableScrollRef.current;
    if (!scrollContainer) return;

    scrollContainer.scrollBy({
      left: direction * Math.max(scrollContainer.clientWidth * 0.8, 240),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  // Détails des résultats pour la modale
  const handleCellClick = (studentId, activityId, levelKey) => {
    const cellResults = results.filter(
      (r) =>
        String(r.student_id) === String(studentId) &&
        String(r.activity_id) === String(activityId) &&
        (levelKey ? String(r.activity_level) === String(levelKey) : !r.activity_level)
    );

    if (cellResults.length === 0) return;

    const student = students.find((s) => String(s.id) === String(studentId));
    const activity = activities.find((a) => String(a.id) === String(activityId));

    setSelectedResult({
      student,
      activity,
      level: levelKey,
      results: cellResults,
      average: getAverageScore(studentId, activityId, levelKey),
    });
    setShowModal(true);
  };

  const handleDeleteAttempt = async (resultToDelete) => {
    if (!resultToDelete?.id || deletingResultId) {
      return;
    }

    const confirmed = await confirmAction(
      "Suppression de tentative",
      "Voulez-vous vraiment supprimer cette tentative ? Cette action est irréversible."
    );

    if (!confirmed) {
      return;
    }

    setDeletingResultId(resultToDelete.id);
    setModalErrorMessage("");

    try {
      const response = await fetch(`${API_URL}/results/${resultToDelete.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Impossible de supprimer ce résultat.");
      }

      const updatedResults = results.filter((r) => String(r.id) !== String(resultToDelete.id));
      setResults(updatedResults);

      if (!selectedResult?.student || !selectedResult?.activity) {
        return;
      }

      const updatedCellResults = updatedResults.filter(
        (r) =>
          String(r.student_id) === String(selectedResult.student.id) &&
          String(r.activity_id) === String(selectedResult.activity.id) &&
          (selectedResult.level
            ? String(r.activity_level) === String(selectedResult.level)
            : !r.activity_level)
      );

      if (updatedCellResults.length === 0) {
        setShowModal(false);
        setSelectedResult(null);
        return;
      }

      const totalScore = updatedCellResults.reduce((sum, r) => {
        const score = Number(r.score);
        return sum + (Number.isNaN(score) ? 0 : score);
      }, 0);

      const average = Math.round((totalScore / updatedCellResults.length) * 100) / 100;

      setSelectedResult((prev) =>
        prev
          ? {
              ...prev,
              results: updatedCellResults,
              average,
            }
          : prev
      );
    } catch (error) {
      console.error("Erreur lors de la suppression du résultat:", error);
      setModalErrorMessage("La suppression a échoué. Veuillez réessayer.");
    } finally {
      setDeletingResultId(null);
    }
  };

  const selectedClass = classes.find((c) => String(c.id) === String(selectedClassId));

  return (
    <div id="results-view" style={{ "--view-background-icon": `url(${VIEW_BACKGROUND_ICON})` }} className="w-full h-screen bg-linear-to-br from-slate-50 to-slate-100 flex flex-col">
      {/* En-tête */}
      <header id="results-view-header" className="bg-white shadow-xs border-b border-slate-200 px-6 py-1">
        <div id="results-view-header-content" className="flex flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-center">
          <div id="results-view-title-block">
            <h1 id="results-view-title" className="text-2xl font-bold text-slate-800">Résultats de la Classe</h1>
            <p id="results-view-subtitle" className="text-sm text-slate-500 mt-1">
              {selectedClass ? selectedClass.name : "Sélectionnez une classe"}
            </p>
          </div>
          <div id="results-view-class-filter" className="w-full sm:flex-1 sm:max-w-xs">
            <label id="results-view-class-filter-label" className="block text-sm font-semibold text-slate-700 mb-2">
              Classe
            </label>
            <select
              id="results-view-class-selector"
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setPinnedStudentId(null);
                setPinnedActivityId(null);
              }}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">Sélectionner une classe</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
            {selectedClassId && !loading && students.length > 0 && activityColumns.length > 0 && (
              <div id="results-view-table-scroll-controls" className="mt-1 flex justify-end gap-1">
                <button
                  id="results-table-scroll-left"
                  type="button"
                  aria-label="Faire défiler le tableau vers la gauche"
                  title="Faire défiler vers la gauche"
                  disabled={!tableScrollEdges.left}
                  onClick={() => scrollResultsTable(-1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-lg text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white"
                >
                  <span aria-hidden="true">←</span>
                </button>
                <button
                  id="results-table-scroll-right"
                  type="button"
                  aria-label="Faire défiler le tableau vers la droite"
                  title="Faire défiler vers la droite"
                  disabled={!tableScrollEdges.right}
                  onClick={() => scrollResultsTable(1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-lg text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white"
                >
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Contenu */}
      <div id="results-view-content" className="flex-1 overflow-auto p-6">
        {!selectedClassId ? (
          <div id="results-view-empty-class" className="flex items-center justify-center h-full">
            <div id="results-view-empty-class-message" className="text-center">
              <p id="results-view-empty-class-text" className="text-lg text-slate-500 font-semibold">
                Sélectionnez une classe pour afficher les résultats
              </p>
            </div>
          </div>
        ) : loading ? (
          <div id="results-view-loading" className="flex items-center justify-center h-full">
            <div id="results-view-loading-message" className="text-center">
              <p id="results-view-loading-text" className="text-lg text-slate-500 font-semibold">Chargement...</p>
            </div>
          </div>
        ) : students.length === 0 ? (
          <div id="results-view-empty-students" className="flex items-center justify-center h-full">
            <div id="results-view-empty-students-message" className="text-center">
              <p id="results-view-empty-students-text" className="text-lg text-slate-500 font-semibold">
                Aucun élève dans cette classe
              </p>
            </div>
          </div>
        ) : activityColumns.length === 0 ? (
          <div id="results-view-empty-activities" className="flex items-center justify-center h-full">
            <div id="results-view-empty-activities-message" className="text-center">
              <p id="results-view-empty-activities-text" className="text-lg text-slate-500 font-semibold">
                Aucune activité disponible
              </p>
            </div>
          </div>
        ) : (
          <div id="results-view-table-panel" className="bg-white rounded-lg shadow-lg overflow-hidden">
            <div
              id="results-view-table-wrapper"
              ref={tableScrollRef}
              className="overflow-x-auto overscroll-x-contain"
              style={{ WebkitOverflowScrolling: "touch" }}
            >
              <table id="results-view-table" className={`border-collapse ${pinnedActivityId ? "w-auto" : "w-full"}`}>
              {/* En-tête du tableau */}
              <thead id="results-view-table-head">
                <tr id="results-view-table-head-main-row" className="bg-slate-100 border-b-2 border-slate-300">
                  {/* Colonne des élèves */}
                  <th id="results-view-student-column-header" className="px-4 py-3 text-left font-semibold text-slate-700 sticky left-0 z-10 bg-slate-100 min-w-[180px]">
                    Élèves
                  </th>

                  {/* Colonnes des activités */}
                  {visibleActivityColumns.map((col) => {
                    const discipline = getActivityDiscipline(col.activity);
                    const disciplineStyles = getDisciplineStyles(discipline);
                    const disciplineLabel = getDisciplineLabel(discipline);

                    return (
                      <th
                        key={col.activity.id}
                        colSpan={col.levels.length}
                        className={`px-4 py-3 text-center border-l ${disciplineStyles.headerBg}`}
                      >
                        <div className="flex flex-col items-center justify-center gap-1">
                          {disciplineLabel && (
                            <span
                              id={`results-activity-discipline-${col.activity.id}`}
                              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${disciplineStyles.badge}`}
                            >
                              {disciplineLabel}
                            </span>
                          )}
                          <button
                            id={`results-activity-name-${col.activity.id}`}
                            type="button"
                            aria-pressed={String(pinnedActivityId) === String(col.activity.id)}
                            title={
                              String(pinnedActivityId) === String(col.activity.id)
                                ? "Afficher toutes les activités"
                                : "Isoler cette activité"
                            }
                            onClick={() =>
                              setPinnedActivityId((currentActivityId) =>
                                String(currentActivityId) === String(col.activity.id)
                                  ? null
                                  : String(col.activity.id)
                              )
                            }
                            className={`inline-flex justify-center items-center gap-1 font-semibold ${disciplineStyles.headerText} focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500 w-full`}
                          >
                            <span>{col.activity.title}</span>
                            {String(pinnedActivityId) === String(col.activity.id) && (
                              <span id={`results-activity-pin-${col.activity.id}`} aria-hidden="true" className="text-base leading-none">
                                📌
                              </span>
                            )}
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>

                {/* Sous-en-tête avec les niveaux */}
                <tr id="results-view-table-head-sort-row" className="bg-slate-50 border-b border-slate-200">
                  <th id="results-view-student-sort-header" className="sticky left-0 z-10 bg-slate-50 px-4 py-2 min-w-[180px]">
                    <div id="results-view-student-sort-controls" className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                      <button
                        id="results-sort-by-name"
                        type="button"
                        onClick={() => setStudentSortMode("name")}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 transition-colors ${
                          studentSortMode === "name"
                            ? "border-indigo-300 bg-indigo-100 text-indigo-700"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        <span aria-hidden="true">⇅</span>
                        <span>Élève</span>
                      </button>
                      <button
                        id="results-sort-by-group"
                        type="button"
                        onClick={() => setStudentSortMode("group")}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 transition-colors ${
                          studentSortMode === "group"
                            ? "border-indigo-300 bg-indigo-100 text-indigo-700"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        <span aria-hidden="true">⇅</span>
                        <span>Groupe</span>
                      </button>
                    </div>
                  </th>
                  {visibleActivityColumns.map((col) => {
                    const discipline = getActivityDiscipline(col.activity);
                    const disciplineStyles = getDisciplineStyles(discipline);

                    return col.levels.map((level) => {
                      const skillDescription = getActiveSkillDescription(col.content, level);

                      return (
                        <th
                          key={`${col.activity.id}-${level || "all"}`}
                          title={skillDescription || undefined}
                          className={`px-3 py-2 text-center font-medium text-xs border-l ${disciplineStyles.subHeaderBg}`}
                        >
                          {level ? `${level}` : "-"}
                        </th>
                      );
                    });
                  })}
                </tr>
              </thead>

              {/* Corps du tableau */}
              <tbody id="results-view-table-body">
                {visibleStudents.map((student) => {
                  const studentGroupColor = student.group_id ? getGroupColor(student.group_id) : null;
                  const rowBg = studentGroupColor ? getGroupRowBg(studentGroupColor) : undefined;
                  return (
                    <tr
                      id={`results-student-row-${student.id}`}
                      key={student.id}
                      className="border-b border-slate-200 hover:brightness-95 transition-all"
                      style={rowBg ? { backgroundColor: rowBg } : undefined}
                    >
                      {/* Cellule de l'élève */}
                      <td
                        id={`results-student-cell-${student.id}`}
                        className="px-4 py-3 font-medium text-slate-800 sticky left-0 z-10 min-w-[180px]"
                        style={{ backgroundColor: rowBg || "#ffffff" }}
                      >
                        <div id={`results-student-info-${student.id}`} className="flex flex-col">
                          <button
                            id={`results-student-name-${student.id}`}
                            type="button"
                            aria-pressed={String(pinnedStudentId) === String(student.id)}
                            title={
                              String(pinnedStudentId) === String(student.id)
                                ? "Afficher tous les élèves"
                                : "Isoler cet élève"
                            }
                            onClick={() =>
                              setPinnedStudentId((currentStudentId) =>
                                String(currentStudentId) === String(student.id)
                                  ? null
                                  : String(student.id)
                              )
                            }
                            className="inline-flex items-center gap-1 self-start text-left font-semibold hover:text-indigo-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500"
                          >
                            {student.firstname} {student.name}
                            {String(pinnedStudentId) === String(student.id) && (
                              <span id={`results-student-pin-${student.id}`} aria-hidden="true">
                                📌
                              </span>
                            )}
                          </button>
                          {student.group_id && (
                            <span
                              id={`results-student-group-${student.id}`}
                              className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-sm text-[11px] font-semibold border self-start"
                              style={getGroupBadgeStyle(studentGroupColor)}
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: studentGroupColor }}
                              />
                              {getGroupName(student.group_id)}
                            </span>
                          )}
                        </div>
                      </td>

                    {/* Cellules de résultats */}
                    {visibleActivityColumns.map((col) => {
                      const discipline = getActivityDiscipline(col.activity);
                      const disciplineStyles = getDisciplineStyles(discipline);

                      return col.levels.map((level) => {
                        const average = getAverageScore(student.id, col.activity.id, level);
                        const scoreColor = getScoreColor(average);

                        return (
                          <td
                            id={`results-cell-${student.id}-${col.activity.id}-${level || "all"}`}
                            key={`${student.id}-${col.activity.id}-${level || "all"}`}
                            className={`px-1 py-1 text-center border-l cursor-pointer ${disciplineStyles.cellBg}`}
                            onClick={() =>
                              average !== null &&
                              handleCellClick(student.id, col.activity.id, level)
                            }
                          >
                            {average !== null ? (
                              <div
                                id={`results-score-${student.id}-${col.activity.id}-${level || "all"}`}
                                className={`rounded-lg py-1 px-1 font-semibold inline-block ${scoreColor} hover:shadow-md transition-shadow`}
                              >
                                {average}
                              </div>
                            ) : (
                              <span className="text-slate-300 text-sm">—</span>
                            )}
                          </td>
                        );
                      });
                    })}
                  </tr>
                );
              })}
              </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Modale de détails */}
      {showModal && selectedResult && (
        <div
          id="results-detail-modal-overlay"
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setShowModal(false)}
        >
          <div
            id="results-detail-modal"
            className="bg-white rounded-lg shadow-2xl max-w-md w-full max-h-[80vh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div id="results-detail-modal-header" className="sticky top-0 bg-linear-to-r from-indigo-600 to-indigo-700 px-6 py-4 text-white flex justify-between items-center">
              <div id="results-detail-modal-title-block">
                <h2 id="results-detail-modal-title" className="text-xl font-bold">Détails des résultats</h2>
                <p id="results-detail-modal-student" className="text-sm text-indigo-100 mt-1">
                  {selectedResult.student.firstname} {selectedResult.student.name}
                </p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="text-white hover:bg-indigo-500 rounded-full p-2 transition-colors"
              >
                ✕
              </button>
            </div>

            <div id="results-detail-modal-content" className="px-6 py-4">
              {modalErrorMessage && (
                <p
                  id="results-detail-modal-error"
                  className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
                >
                  {modalErrorMessage}
                </p>
              )}
              <div id="results-detail-modal-summary" className="mb-4">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <h3 id="results-detail-modal-activity" className="font-semibold text-slate-800 text-lg">
                    {selectedResult.activity.title}
                  </h3>
                  {getActivityDiscipline(selectedResult.activity) && (
                    <span
                      id="results-detail-modal-discipline"
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        getDisciplineStyles(getActivityDiscipline(selectedResult.activity)).badge
                      }`}
                    >
                      {getDisciplineLabel(getActivityDiscipline(selectedResult.activity))}
                    </span>
                  )}
                </div>
                {selectedResult.level && (
                  <p id="results-detail-modal-level" className="text-sm text-slate-600 mb-3">
                    Niveau : <span className="font-medium">{selectedResult.level}</span>
                  </p>
                )}
                <div id="results-detail-modal-average" className={`rounded-lg py-3 px-4 text-center mb-4 ${getScoreColor(selectedResult.average)}`}>
                  <p id="results-detail-modal-average-label" className="text-xs text-slate-600 font-medium mb-1">Moyenne</p>
                  <p id="results-detail-modal-average-value" className="text-2xl font-bold">{selectedResult.average}</p>
                </div>
              </div>

              <div id="results-detail-modal-attempts" className="space-y-3">
                <h4 id="results-detail-modal-attempts-title" className="font-semibold text-slate-800">Tentatives ({selectedResult.results.length})</h4>
                {selectedResult.results
                  .slice()
                  .sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at))
                  .map((result, idx) => {
                    const gameStateSummary = String(result?.game_state_summary || "").trim();

                    return (
                    <div
                      id={`results-detail-attempt-${result.id}`}
                      key={result.id}
                      className="w-full text-left bg-slate-50 rounded-lg p-3 border border-slate-200"
                    >
                      <div id={`results-detail-attempt-header-${result.id}`} className="flex justify-between items-start mb-1">
                        <div>
                          <span id={`results-detail-attempt-title-${result.id}`} className="font-medium text-slate-800 block">Tentative {selectedResult.results.length - idx}</span>
                          <p id={`results-detail-attempt-date-${result.id}`} className="text-xs text-slate-500 mt-0.5">
                            {new Date(result.completed_at).toLocaleDateString("fr-FR", {
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <span id={`results-detail-attempt-score-${result.id}`} className={`text-sm font-semibold px-2 py-1 rounded-sm ${getScoreColor(result.score)}`}>
                            {result.score}
                          </span>
                          <button
                            type="button"
                            disabled={deletingResultId !== null}
                            onClick={() => handleDeleteAttempt(result)}
                            title="Supprimer cette tentative"
                            className="text-xs text-red-600 hover:text-red-800 hover:underline disabled:opacity-50"
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>
                      
                      {gameStateSummary && (
                        <p
                          id={`results-detail-attempt-game-state-summary-${result.id}`}
                          className="mt-1 text-xs text-slate-600"
                          dangerouslySetInnerHTML={{ __html: gameStateSummary }}
                        />
                      )}

                      {result.screenshot_path && (
                        <div id={`results-detail-attempt-screenshot-${result.id}`} className="mt-2">
                          <a 
                            href={`${API_URL.replace('/api', '')}/${result.screenshot_path}`} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="block w-24 h-16 border border-slate-300 rounded-sm overflow-hidden hover:opacity-80 transition-opacity"
                            title="Cliquez pour agrandir"
                          >
                            <img 
                              src={`${API_URL.replace('/api', '')}/${result.screenshot_path}`} 
                              alt="Capture du résultat" 
                              className="w-full h-full object-cover" 
                            />
                          </a>
                        </div>
                      )}
                    </div>
                    );
                  })}
              </div>
            </div>

            <div id="results-detail-modal-footer" className="bg-slate-50 px-6 py-4 border-t border-slate-200 sticky bottom-0">
              <button
                id="results-detail-modal-close"
                onClick={() => setShowModal(false)}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmModal
        {...confirmModalState}
        confirmStyle="danger"
        confirmText="Confirmer"
      />
    </div>
  );
};

export default ResultsView;
