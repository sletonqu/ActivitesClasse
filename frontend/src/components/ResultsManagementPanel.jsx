import React, { useEffect, useState } from "react";
import { ClearIcon, DeleteAllIcon, DeleteIcon } from "./ActionIcons";
import { API_URL } from "../config/api";
import { fetchResults } from "../utils/dataLoaders";

export const getActivityLabelFromList = (activities, activityId) => {
  const activity = activities.find((a) => String(a.id) === String(activityId));
  return activity ? activity.title : "Activité inconnue";
};

const parseActivityContentObject = (activities, activityId) => {
  const activity = activities.find((item) => String(item.id) === String(activityId)) || null;
  if (!activity) return null;

  if (activity.content && typeof activity.content === "object") {
    return activity.content;
  }

  if (typeof activity.content === "string" && activity.content.trim()) {
    try {
      return JSON.parse(activity.content);
    } catch {
      return null;
    }
  }

  return null;
};

export const getResultLevelLabelFromActivities = (activities, result) => {
  if (!result) return "";
  if (result.activity_level_label && String(result.activity_level_label).trim()) {
    return String(result.activity_level_label).trim();
  }

  const levelKey = String(result.activity_level || "").trim();
  if (!levelKey) return "";

  const content = parseActivityContentObject(activities, result.activity_id);
  return content?.levels?.[levelKey]?.label || levelKey;
};

const ResultsManagementPanel = ({
  selectedClassId = "",
  students = [],
  groups = [],
  activities = [],
  confirmAction = null,
  initialSelectedStudentId = "",
  initialResults = null,
  hideTitle = false,
}) => {
  const [selectedResultStudentId, setSelectedResultStudentId] = useState(
    initialSelectedStudentId ? String(initialSelectedStudentId) : ""
  );
  const [selectedResultGroupId, setSelectedResultGroupId] = useState("");
  const [selectedResultActivityId, setSelectedResultActivityId] = useState("");
  const [selectedResultId, setSelectedResultId] = useState("");
  const [studentResults, setStudentResults] = useState(() =>
    Array.isArray(initialResults) ? initialResults : []
  );
  const [loadingResults, setLoadingResults] = useState(false);
  const [resultsError, setResultsError] = useState("");
  const [deletingResultId, setDeletingResultId] = useState("");
  const [deletingAllResults, setDeletingAllResults] = useState(false);

  useEffect(() => {
    if (
      selectedResultStudentId &&
      !students.some((student) => String(student.id) === String(selectedResultStudentId))
    ) {
      setSelectedResultStudentId("");
      setStudentResults([]);
      setSelectedResultId("");
    }
  }, [students, selectedResultStudentId]);

  useEffect(() => {
    const loadResultsForStudent = async (studentId) => {
      if (!studentId) {
        setStudentResults([]);
        setSelectedResultId("");
        return;
      }

      setLoadingResults(true);
      setResultsError("");
      try {
        const data = await fetchResults({ studentId, includeGameState: false });
        const filtered = data
          .filter((r) => String(r.student_id) === String(studentId))
          .sort((a, b) => {
            const dateA = new Date(a.completed_at || 0).getTime();
            const dateB = new Date(b.completed_at || 0).getTime();
            return dateB - dateA;
          });

        setStudentResults(filtered);
        setSelectedResultId("");
      } catch (err) {
        setStudentResults([]);
        setSelectedResultId("");
        setResultsError(err.message || "Erreur inconnue");
      } finally {
        setLoadingResults(false);
      }
    };

    loadResultsForStudent(selectedResultStudentId);
  }, [selectedResultStudentId]);

  const selectedResultStudent = students.find(
    (student) => String(student.id) === String(selectedResultStudentId)
  );

  const filteredStudents = selectedResultGroupId
    ? students.filter((s) => String(s.group_id) === String(selectedResultGroupId))
    : students;

  const filteredResults = selectedResultActivityId
    ? studentResults.filter((r) => String(r.activity_id) === String(selectedResultActivityId))
    : studentResults;

  const handleDeleteResult = async (resultId) => {
    setDeletingResultId(String(resultId));
    setResultsError("");

    try {
      const res = await fetch(`${API_URL}/results/${resultId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erreur lors de la suppression du résultat");
      }

      setStudentResults((prev) => prev.filter((result) => String(result.id) !== String(resultId)));
      if (String(selectedResultId) === String(resultId)) {
        setSelectedResultId("");
      }
    } catch (err) {
      setResultsError(err.message || "Erreur inconnue");
    } finally {
      setDeletingResultId("");
    }
  };

  const handleDeleteAllResults = async () => {
    if (!selectedResultStudentId || studentResults.length === 0) return;

    const confirmed = confirmAction
      ? await confirmAction(
          "Supprimer les résultats",
          "Confirmer la suppression de tous les résultats de cet élève ?"
        )
      : true;
    if (!confirmed) return;

    setDeletingAllResults(true);
    setResultsError("");

    try {
      await Promise.all(
        studentResults.map(async (result) => {
          const res = await fetch(`${API_URL}/results/${result.id}`, {
            method: "DELETE",
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "Erreur lors de la suppression de tous les résultats");
          }
        })
      );

      setStudentResults([]);
      setSelectedResultId("");
    } catch (err) {
      setResultsError(err.message || "Erreur inconnue");
    } finally {
      setDeletingAllResults(false);
    }
  };

  return (
    <div id="results-panel-root" className="w-full flex flex-col gap-6 mb-6 lg:flex-row">
      <section
        id="results-panel-filter-section"
        className="w-full bg-white rounded-xl shadow-sm p-6 lg:w-1/2"
      >
        {!hideTitle && (
          <h3 id="results-panel-title" className="text-xl font-bold text-slate-800 mb-4">
            Gestion des Résultats
          </h3>
        )}

        {!selectedClassId ? (
          <p className="text-slate-500 text-sm">
            Sélectionnez une classe active pour gérer les résultats.
          </p>
        ) : students.length === 0 ? (
          <p className="text-slate-500 text-sm">Aucun élève trouvé dans cette classe.</p>
        ) : (
          <div id="results-panel-filters" className="flex flex-col gap-4">
            <div id="results-panel-group-selector">
              <label className="block text-sm font-semibold text-slate-700 mb-2">Groupe</label>
              <select
                value={selectedResultGroupId}
                onChange={(e) => setSelectedResultGroupId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
              >
                <option value="">Tous les groupes</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </div>

            <div id="results-panel-student-selector">
              <label className="block text-sm font-semibold text-slate-700 mb-2">Élève</label>
              <select
                value={selectedResultStudentId}
                onChange={(e) => setSelectedResultStudentId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
              >
                <option value="">Sélectionner un élève</option>
                {filteredStudents.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.firstname} {student.name}
                  </option>
                ))}
              </select>
            </div>

            <div id="results-panel-activity-selector">
              <label className="block text-sm font-semibold text-slate-700 mb-2">Activité</label>
              <select
                value={selectedResultActivityId}
                onChange={(e) => setSelectedResultActivityId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
              >
                <option value="">Toutes les activités</option>
                {activities.map((activity) => (
                  <option key={activity.id} value={activity.id}>
                    {activity.title}
                  </option>
                ))}
              </select>
            </div>

            {(selectedResultGroupId || selectedResultActivityId) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedResultGroupId("");
                  setSelectedResultActivityId("");
                }}
                className="inline-flex items-center gap-1.5 text-sm text-sky-600 hover:text-sky-700 font-medium self-start"
              >
                <ClearIcon />
                Réinitialiser les filtres
              </button>
            )}
          </div>
        )}
      </section>

      <section
        id="results-panel-list-section"
        className="w-full bg-white rounded-xl shadow-sm p-6 lg:w-1/2"
      >
        <h3 id="results-panel-list-title" className="text-xl font-bold text-slate-800 mb-4">
          Résultats de l'élève
        </h3>

        {!selectedClassId ? (
          <p className="text-slate-500 text-sm">Aucune classe active.</p>
        ) : !selectedResultStudentId ? (
          <p className="text-slate-500 text-sm">
            Sélectionnez un élève pour afficher ses résultats.
          </p>
        ) : loadingResults ? (
          <p className="text-slate-500 text-sm">Chargement...</p>
        ) : resultsError ? (
          <div
            id="results-panel-error"
            className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-sm text-rose-700"
          >
            {resultsError}
          </div>
        ) : filteredResults.length === 0 ? (
          <p className="text-slate-500 text-sm">
            {selectedResultActivityId
              ? "Aucun résultat pour cette activité."
              : "Aucun résultat enregistré pour cet élève."}
          </p>
        ) : (
          <div id="results-panel-content">
            <div
              id="results-panel-content-header"
              className="flex items-center justify-between mb-3 gap-3"
            >
              <p className="text-sm text-slate-600">
                Élève:{" "}
                <span className="font-semibold text-slate-800">
                  {selectedResultStudent?.firstname} {selectedResultStudent?.name}
                </span>
              </p>
              <button
                type="button"
                onClick={handleDeleteAllResults}
                disabled={deletingAllResults || filteredResults.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-rose-600 text-white rounded-sm hover:bg-rose-700 disabled:opacity-60"
              >
                <DeleteAllIcon />
                {deletingAllResults ? "Suppression..." : "Supprimer Tout"}
              </button>
            </div>
            <ul id="results-panel-list" className="space-y-3">
              {filteredResults.map((result) => {
                const levelLabel = getResultLevelLabelFromActivities(activities, result);
                return (
                  <li
                    id={`result-row-${result.id}`}
                    key={result.id}
                    onMouseEnter={() => setSelectedResultId(String(result.id))}
                    onFocus={() => setSelectedResultId(String(result.id))}
                    tabIndex={0}
                    className={`border rounded-lg p-3 cursor-default transition-colors ${
                      String(selectedResultId) === String(result.id)
                        ? "border-indigo-400 bg-indigo-50"
                        : "border-slate-200"
                    }`}
                  >
                    <div
                      id={`result-row-actions-${result.id}`}
                      className="flex items-center justify-between gap-3"
                    >
                      <p className="font-semibold text-slate-800">
                        {getActivityLabelFromList(activities, result.activity_id)}
                      </p>
                      {String(selectedResultId) === String(result.id) && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleDeleteResult(result.id);
                          }}
                          title="Supprimer le résultat"
                          disabled={deletingResultId === String(result.id) || deletingAllResults}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-rose-600 text-white rounded-sm hover:bg-rose-700 disabled:opacity-60"
                        >
                          <DeleteIcon />
                          {deletingResultId === String(result.id) ? "Suppression..." : ""}
                        </button>
                      )}
                    </div>
                    {levelLabel && (
                      <p className="text-sm text-slate-600">Niveau : {levelLabel}</p>
                    )}
                    <p className="text-sm text-slate-600">Score: {result.score}/20</p>
                    <p className="text-sm text-slate-500">
                      Date:{" "}
                      {result.completed_at
                        ? new Date(result.completed_at).toLocaleString()
                        : "Non définie"}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
};

export default ResultsManagementPanel;
