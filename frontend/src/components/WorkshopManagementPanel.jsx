import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CopyIcon, ExternalLinkIcon, RefreshIcon, ResetIcon } from "./ActionIcons";
import useAutoDismissMessage from "../hooks/useAutoDismissMessage";
import { DEFAULT_GROUP_COLOR, getGroupBadgeStyle } from "../utils/groupColors";
import { API_URL } from "../config/api";
import { fetchResults } from "../utils/dataLoaders";
import { parseActivityContent } from "../utils/activityUtils";
import {
  MAX_VISIBLE_WORKSHOP_ATTEMPTS,
  computeStudentWorkshopProgress,
  computeWorkshopGroupSummary,
  filterAndSortWorkshopRows,
  filterResultsByPeriod,
  formatAttemptTime,
  formatScoreValue,
  getCompactLevelLabel,
  getFullLevelLabel,
  getWorkshopScoreBadgeClasses,
} from "../utils/workshopProgress";

const AUTO_REFRESH_INTERVAL_MS = 8000;

const normalizePublicUrl = (url) => {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/\/+$/, "");
  }
  return `https://${trimmed.replace(/\/+$/, "")}`;
};

const buildFocusedActivityUrl = ({ classId, groupId, activityId, studentId }) => {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "http://localhost";
  const url = new URL("/", origin);
  url.searchParams.set("classId", String(classId));
  url.searchParams.set("groupId", String(groupId));
  url.searchParams.set("activityId", String(activityId));
  url.searchParams.set("studentId", String(studentId));
  return url.toString();
};

export const computeWorkshopGroupStudents = (students, groups, selectedGroupId) => {
  if (!selectedGroupId) {
    return [];
  }

  return (
    selectedGroupId === "ALL"
      ? students.filter((student) => Boolean(student.group_id))
      : students.filter((student) => String(student.group_id) === String(selectedGroupId))
  ).sort((a, b) => {
    if (selectedGroupId === "ALL") {
      const groupA =
        groups.find((g) => String(g.id) === String(a.group_id))?.name || a.group_name || "";
      const groupB =
        groups.find((g) => String(g.id) === String(b.group_id))?.name || b.group_name || "";
      const groupCompare = groupA.localeCompare(groupB, "fr");
      if (groupCompare !== 0) return groupCompare;
    }
    const left = `${a.firstname || ""} ${a.name || ""}`.trim().toLowerCase();
    const right = `${b.firstname || ""} ${b.name || ""}`.trim().toLowerCase();
    return left.localeCompare(right, "fr");
  });
};

const WorkshopManagementPanel = ({
  selectedClass,
  students = [],
  groups = [],
  activities = [],
  selectedGroup: selectedGroupProp = undefined,
  selectedActivity: selectedActivityProp = undefined,
  groupStudents: groupStudentsProp = undefined,
  selectedGroupId: selectedGroupIdProp = undefined,
  selectedActivityId: selectedActivityIdProp = undefined,
  onSelectGroupId = undefined,
  onSelectActivityId = undefined,
  initialGroupId = "",
  initialActivityId = "",
  defaultNetworkMode = "ngrok",
  initialResults = null,
  initialPeriodFilter = "today",
}) => {
  const isControlledGroup = typeof onSelectGroupId === "function";
  const isControlledActivity = typeof onSelectActivityId === "function";

  const [internalGroupId, setInternalGroupId] = useState(
    selectedGroupIdProp !== undefined ? String(selectedGroupIdProp) : String(initialGroupId || "")
  );
  const [internalActivityId, setInternalActivityId] = useState(
    selectedActivityIdProp !== undefined
      ? String(selectedActivityIdProp)
      : String(initialActivityId || "")
  );

  const activeGroupId = isControlledGroup ? selectedGroupIdProp || "" : internalGroupId;
  const activeActivityId = isControlledActivity ? selectedActivityIdProp || "" : internalActivityId;
  const handleSelectGroupId = isControlledGroup ? onSelectGroupId : setInternalGroupId;
  const handleSelectActivityId = isControlledActivity ? onSelectActivityId : setInternalActivityId;

  useEffect(() => {
    if (isControlledGroup) return;
    setInternalGroupId((previousGroupId) => {
      if (previousGroupId === "ALL") {
        return groups.length > 0 ? "ALL" : "";
      }
      return groups.some((group) => String(group.id) === String(previousGroupId))
        ? previousGroupId
        : "";
    });
  }, [groups, isControlledGroup]);

  useEffect(() => {
    if (isControlledActivity) return;
    setInternalActivityId((previousActivityId) =>
      activities.some((activity) => String(activity.id) === String(previousActivityId))
        ? previousActivityId
        : ""
    );
  }, [activities, isControlledActivity]);

  const selectedGroup = useMemo(() => {
    if (selectedGroupProp !== undefined) return selectedGroupProp;
    if (activeGroupId === "ALL") {
      return { id: "ALL", name: "Tous les groupes" };
    }
    return groups.find((group) => String(group.id) === String(activeGroupId)) || null;
  }, [selectedGroupProp, activeGroupId, groups]);

  const selectedActivity = useMemo(() => {
    if (selectedActivityProp !== undefined) return selectedActivityProp;
    return activities.find((activity) => String(activity.id) === String(activeActivityId)) || null;
  }, [selectedActivityProp, activeActivityId, activities]);

  const selectedActivityContent = useMemo(
    () => parseActivityContent(selectedActivity?.content),
    [selectedActivity?.content]
  );

  const groupStudents = useMemo(() => {
    if (groupStudentsProp !== undefined) return groupStudentsProp;
    return computeWorkshopGroupStudents(students, groups, activeGroupId);
  }, [groupStudentsProp, students, groups, activeGroupId]);

  const [message, setMessage] = useState("");
  const { show: showMessage, fade: fadeMessage } = useAutoDismissMessage(message, setMessage);
  const [networkMode, setNetworkMode] = useState(defaultNetworkMode); // "ngrok" | "local"
  const [tokensByStudentId, setTokensByStudentId] = useState({});
  const [loadingTokens, setLoadingTokens] = useState(false);

  // Suivi des résultats de l'atelier (Niveau 1)
  const [results, setResults] = useState(() =>
    Array.isArray(initialResults) ? initialResults : []
  );
  const [loadingResults, setLoadingResults] = useState(false);
  const [refreshingResults, setRefreshingResults] = useState(false);
  const [resultsError, setResultsError] = useState("");
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [periodFilter, setPeriodFilter] = useState(initialPeriodFilter); // "today" | "session" | "all"
  const [sessionStartMs, setSessionStartMs] = useState(() => Date.now());
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "completed" | "waiting"
  const [sortMode, setSortMode] = useState("default");
  const [expandedStudentIds, setExpandedStudentIds] = useState({});
  const [selectedAttemptByStudentId, setSelectedAttemptByStudentId] = useState({});

  const latestFetchRequestRef = useRef(0);

  const ngrokPublicUrl = normalizePublicUrl(import.meta.env.VITE_NGROK_PUBLIC_URL || "");
  const isReady = Boolean(selectedClass?.id && selectedGroup?.id && selectedActivity?.id);
  const hasStaticResults = Array.isArray(initialResults);

  // Génération des jetons Focus pour le mode ngrok
  useEffect(() => {
    if (networkMode !== "ngrok" || !isReady || groupStudents.length === 0) {
      return;
    }

    const studentIds = groupStudents.map((s) => s.id);
    setLoadingTokens(true);

    fetch(`${API_URL}/focus/tokens`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        classId: selectedClass.id,
        groupId: selectedGroup.id === "ALL" ? groupStudents[0]?.group_id || 0 : selectedGroup.id,
        activityId: selectedActivity.id,
        studentIds,
      }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Erreur génération jetons");
        const data = await res.json();
        const map = {};
        data.tokens.forEach(({ studentId, token }) => {
          map[studentId] = token;
        });
        setTokensByStudentId(map);
      })
      .catch((err) => {
        console.error("Erreur lors de la génération des jetons focus:", err);
      })
      .finally(() => {
        setLoadingTokens(false);
      });
  }, [networkMode, isReady, selectedClass?.id, selectedGroup?.id, selectedActivity?.id, groupStudents]);

  // Chargement et rafraîchissement des résultats pour le suivi de l'atelier
  const loadWorkshopResults = useCallback(
    async ({ silent = false } = {}) => {
      if (hasStaticResults) {
        return;
      }

      if (!isReady) {
        setResults([]);
        setResultsError("");
        setLastUpdatedAt(null);
        return;
      }

      const requestId = latestFetchRequestRef.current + 1;
      latestFetchRequestRef.current = requestId;

      if (silent) {
        setRefreshingResults(true);
      } else {
        setLoadingResults(true);
      }

      try {
        const fetched = await fetchResults({
          classId: selectedClass.id,
          activityId: selectedActivity.id,
          groupId: selectedGroup.id === "ALL" ? undefined : selectedGroup.id,
          includeGameState: false,
        });

        if (latestFetchRequestRef.current !== requestId) {
          return;
        }

        setResults(fetched);
        setResultsError("");
        setLastUpdatedAt(new Date());
      } catch (err) {
        if (latestFetchRequestRef.current !== requestId) {
          return;
        }
        setResultsError(err?.message || "Impossible de charger le suivi de l'atelier.");
      } finally {
        if (latestFetchRequestRef.current === requestId) {
          setLoadingResults(false);
          setRefreshingResults(false);
        }
      }
    },
    [hasStaticResults, isReady, selectedClass?.id, selectedActivity?.id, selectedGroup?.id]
  );

  useEffect(() => {
    if (hasStaticResults) {
      setResults(initialResults);
      return;
    }

    setExpandedStudentIds({});
    setSelectedAttemptByStudentId({});
    setResults([]);
    setResultsError("");
    loadWorkshopResults({ silent: false });
  }, [hasStaticResults, initialResults, loadWorkshopResults]);

  useEffect(() => {
    if (hasStaticResults || !isReady || !autoRefreshEnabled) {
      return undefined;
    }

    const intervalId = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      loadWorkshopResults({ silent: true });
    }, AUTO_REFRESH_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [hasStaticResults, isReady, autoRefreshEnabled, loadWorkshopResults]);

  const studentLinks = useMemo(() => {
    if (!selectedClass?.id || !selectedGroup?.id || !selectedActivity?.id) {
      return [];
    }

    return groupStudents.map((student) => {
      let url = "";

      if (networkMode === "ngrok") {
        const token = tokensByStudentId[student.id];
        const base = ngrokPublicUrl
          ? ngrokPublicUrl.replace(/\/+$/, "")
          : typeof window !== "undefined" && window.location?.origin
            ? window.location.origin
            : "http://localhost";
        url = token ? `${base}/?focusToken=${encodeURIComponent(token)}` : "";
      } else {
        url = buildFocusedActivityUrl({
          classId: selectedClass.id,
          groupId: student.group_id || selectedGroup.id,
          activityId: selectedActivity.id,
          studentId: student.id,
        });
      }

      return {
        student,
        url,
      };
    });
  }, [
    groupStudents,
    selectedActivity?.id,
    selectedClass?.id,
    selectedGroup?.id,
    networkMode,
    tokensByStudentId,
    ngrokPublicUrl,
  ]);

  // Regroupement des résultats par élève (période sélectionnée + historique total)
  const studentRows = useMemo(() => {
    const allByStudentId = new Map();
    const periodResults = filterResultsByPeriod(results, periodFilter, {
      sessionStartMs,
      nowMs: Date.now(),
    });
    const periodByStudentId = new Map();

    results.forEach((item) => {
      const key = String(item.student_id);
      allByStudentId.set(key, (allByStudentId.get(key) || 0) + 1);
    });

    periodResults.forEach((item) => {
      const key = String(item.student_id);
      const list = periodByStudentId.get(key);
      if (list) {
        list.push(item);
      } else {
        periodByStudentId.set(key, [item]);
      }
    });

    return studentLinks.map(({ student, url }) => {
      const key = String(student.id);
      const progress = computeStudentWorkshopProgress(
        periodByStudentId.get(key) || [],
        allByStudentId.get(key) || 0
      );

      return {
        student,
        url,
        progress,
      };
    });
  }, [studentLinks, results, periodFilter, sessionStartMs]);

  const groupSummary = useMemo(
    () => computeWorkshopGroupSummary(studentRows),
    [studentRows]
  );

  const visibleRows = useMemo(
    () =>
      filterAndSortWorkshopRows(studentRows, {
        statusFilter,
        sortMode,
      }),
    [studentRows, statusFilter, sortMode]
  );

  const handleCopy = async (url, student) => {
    if (!url) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const temporaryInput = document.createElement("textarea");
        temporaryInput.value = url;
        temporaryInput.setAttribute("readonly", "");
        temporaryInput.style.position = "absolute";
        temporaryInput.style.left = "-9999px";
        document.body.appendChild(temporaryInput);
        temporaryInput.select();
        document.execCommand("copy");
        document.body.removeChild(temporaryInput);
      }

      const studentName = `${student.firstname || ""} ${student.name || ""}`.trim() || "cet élève";
      setMessage(`URL copiée pour ${studentName}.`);
    } catch {
      setMessage("Impossible de copier l'URL automatiquement.");
    }
  };

  const handleOpen = (url) => {
    if (!url) return;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleResetSession = () => {
    setSessionStartMs(Date.now());
    setPeriodFilter("session");
    setMessage("Nouveau suivi de séance démarré à partir de maintenant.");
  };

  const toggleExpandAttempts = (studentId) => {
    setExpandedStudentIds((prev) => ({
      ...prev,
      [studentId]: !prev[studentId],
    }));
  };

  const toggleSelectAttempt = (studentId, attemptId) => {
    setSelectedAttemptByStudentId((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === attemptId ? null : attemptId,
    }));
  };

  const activeActivities = useMemo(
    () => activities.filter((activity) => !activity.status || activity.status === "Active"),
    [activities]
  );

  const lastUpdatedLabel = lastUpdatedAt
    ? formatAttemptTime(lastUpdatedAt.toISOString(), { includeDate: false })
    : "";

  const screenshotBaseUrl = API_URL.replace(/\/api\/?$/, "");

  return (
    <section id="workshop-management-panel" className="glass-panel w-full rounded-xl p-3 sm:p-4">
      <div
        id="workshop-management-header"
        className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="space-y-0.5">
          <h2
            id="workshop-management-title"
            className="text-sm sm:text-base font-extrabold text-slate-800"
          >
            Atelier : suivi et liens focus par élève
          </h2>
          {isReady && (
            <span
              id="workshop-management-selection"
              className="text-[11px] sm:text-xs font-semibold text-slate-600"
            >
              {selectedGroup?.name || "Groupe"} - {selectedActivity?.title || "Activité"}
            </span>
          )}
        </div>

        <div
          id="workshop-management-mode-toggle"
          className="inline-flex rounded-lg bg-slate-200/80 p-0.5 text-xs font-bold"
        >
          <button
            id="workshop-mode-local-button"
            type="button"
            onClick={() => setNetworkMode("local")}
            className={`rounded-md px-2.5 py-1 transition-all ${
              networkMode === "local"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Réseau local (TBI / Wi-Fi)
          </button>
          <button
            id="workshop-mode-ngrok-button"
            type="button"
            onClick={() => setNetworkMode("ngrok")}
            className={`rounded-md px-2.5 py-1 transition-all ${
              networkMode === "ngrok"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Tablettes Internet (ngrok)
          </button>
        </div>
      </div>

      {networkMode === "ngrok" && !ngrokPublicUrl && (
        <div
          id="workshop-ngrok-warning"
          className="mt-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800"
        >
          <strong>Configuration requise :</strong> La variable{" "}
          <code className="font-mono font-bold">VITE_NGROK_PUBLIC_URL</code> n'est pas définie dans
          votre fichier <code className="font-mono">.env</code> (ex:{" "}
          <code className="font-mono">https://mon-tunnel.ngrok-free.app</code>). Les liens
          utiliseront l'hôte actuel par défaut.
        </div>
      )}

      <div id="workshop-management-controls" className="mt-3 grid gap-2 sm:grid-cols-2">
        <div id="workshop-management-group-field" className="space-y-1">
          <label
            htmlFor="workshop-management-group-selector"
            className="block text-[11px] sm:text-xs font-semibold text-slate-600"
          >
            Groupe
          </label>
          <select
            id="workshop-management-group-selector"
            value={activeGroupId}
            onChange={(event) => handleSelectGroupId(event.target.value)}
            disabled={!selectedClass?.id}
            className="w-full border border-slate-300 bg-white/80 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-400 disabled:opacity-60"
          >
            <option value="">Sélectionner un groupe</option>
            {groups.length > 0 && <option value="ALL">Tous les groupes</option>}
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </div>

        <div id="workshop-management-activity-field" className="space-y-1">
          <label
            htmlFor="workshop-management-activity-selector"
            className="block text-[11px] sm:text-xs font-semibold text-slate-600"
          >
            Activité
          </label>
          <select
            id="workshop-management-activity-selector"
            value={activeActivityId}
            onChange={(event) => handleSelectActivityId(event.target.value)}
            disabled={!selectedClass?.id}
            className="w-full border border-slate-300 bg-white/80 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-400 disabled:opacity-60"
          >
            <option value="">Sélectionner une activité</option>
            {activeActivities.map((activity) => (
              <option key={activity.id} value={activity.id}>
                {activity.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!selectedClass?.id ? (
        <p
          id="workshop-management-empty-class"
          className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white/30 px-3 py-2 text-xs text-slate-600"
        >
          Sélectionnez une classe pour préparer un atelier.
        </p>
      ) : !selectedGroup?.id ? (
        <p
          id="workshop-management-empty-group"
          className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white/30 px-3 py-2 text-xs text-slate-600"
        >
          Sélectionnez un groupe de la classe pour suivre l'atelier et générer les liens.
        </p>
      ) : !selectedActivity?.id ? (
        <p
          id="workshop-management-empty-activity"
          className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white/30 px-3 py-2 text-xs text-slate-600"
        >
          Sélectionnez une activité active pour suivre l'atelier et générer les liens focus.
        </p>
      ) : studentLinks.length === 0 ? (
        <p
          id="workshop-management-empty-students"
          className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white/30 px-3 py-2 text-xs text-slate-600"
        >
          {activeGroupId === "ALL"
            ? "Aucun élève trouvé dans les groupes de cette classe."
            : "Aucun élève trouvé dans ce groupe."}
        </p>
      ) : (
        <>
          {/* Bandeau de synthèse & contrôles de suivi */}
          <div
            id="workshop-management-summary"
            className="mt-3 rounded-xl border border-slate-200 bg-white/85 p-3 space-y-2.5"
          >
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <div
                id="workshop-management-kpis"
                className="flex flex-wrap items-center gap-1.5 text-xs"
              >
                <span
                  id="workshop-management-kpi-completed"
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Terminés : {groupSummary.completedStudents}/{groupSummary.totalStudents}
                </span>
                <span
                  id="workshop-management-kpi-waiting"
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-semibold text-slate-600"
                >
                  En attente : {groupSummary.waitingStudents}
                </span>
                <span
                  id="workshop-management-kpi-attempts"
                  className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700"
                >
                  {groupSummary.totalAttempts}{" "}
                  {groupSummary.totalAttempts > 1 ? "essais" : "essai"}
                </span>
                {groupSummary.averageScore !== null && (
                  <span
                    id="workshop-management-kpi-average"
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-bold ${getWorkshopScoreBadgeClasses(
                      groupSummary.averageScore
                    )}`}
                    title="Moyenne du dernier essai de chaque élève ayant terminé sur la période"
                  >
                    Moy. actuelle : {formatScoreValue(groupSummary.averageScore)}/20
                  </span>
                )}
              </div>

              <div
                id="workshop-management-sync-controls"
                className="flex flex-wrap items-center gap-1.5 text-[11px]"
              >
                {lastUpdatedLabel && (
                  <span
                    id="workshop-management-last-updated"
                    className="font-medium text-slate-500"
                  >
                    MAJ {lastUpdatedLabel}
                  </span>
                )}
                <button
                  id="workshop-management-autorefresh-toggle"
                  type="button"
                  onClick={() => setAutoRefreshEnabled((prev) => !prev)}
                  aria-pressed={autoRefreshEnabled}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-semibold transition-colors ${
                    autoRefreshEnabled
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                  title={
                    autoRefreshEnabled
                      ? "Actualisation automatique toutes les 8 secondes activée"
                      : "Actualisation automatique en pause"
                  }
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      autoRefreshEnabled ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                    }`}
                  />
                  Auto (8s)
                </button>
                <button
                  id="workshop-management-refresh-button"
                  type="button"
                  onClick={() => loadWorkshopResults({ silent: true })}
                  disabled={loadingResults || refreshingResults}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  title="Actualiser les résultats de l'atelier"
                >
                  <RefreshIcon
                    className={`h-3.5 w-3.5 ${refreshingResults ? "animate-spin" : ""}`}
                  />
                  Actualiser
                </button>
              </div>
            </div>

            {/* Barre de progression du groupe */}
            <div className="space-y-1">
              <div
                id="workshop-management-group-progressbar"
                role="progressbar"
                aria-label="Avancement global de l'atelier"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={groupSummary.completionPercent}
                className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80"
              >
                <div
                  className="h-full rounded-full bg-linear-to-r from-sky-500 to-emerald-500 transition-all duration-300"
                  style={{ width: `${groupSummary.completionPercent}%` }}
                />
              </div>
            </div>

            {/* Filtres de période, statut et tri */}
            <div
              id="workshop-management-filters"
              className="flex flex-col gap-2 border-t border-slate-100 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  id="workshop-management-period-filter"
                  className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold"
                >
                  {[
                    { key: "today", label: "Aujourd'hui" },
                    { key: "session", label: "Cette séance" },
                    { key: "all", label: "Tout" },
                  ].map((option) => (
                    <button
                      key={option.key}
                      id={`workshop-period-${option.key}-button`}
                      type="button"
                      onClick={() => setPeriodFilter(option.key)}
                      className={`rounded-md px-2 py-1 transition-all ${
                        periodFilter === option.key
                          ? "bg-white text-indigo-700 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                {periodFilter === "session" && (
                  <button
                    id="workshop-management-reset-session-button"
                    type="button"
                    onClick={handleResetSession}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-800"
                    title="Redémarrer le compteur de séance à partir de maintenant"
                  >
                    <ResetIcon className="h-3.5 w-3.5" />
                    Nouvelle séance
                  </button>
                )}

                <div
                  id="workshop-management-status-filter"
                  className="inline-flex flex-wrap items-center gap-1 text-[11px] font-semibold"
                >
                  {[
                    { key: "all", label: `Tous (${groupSummary.totalStudents})` },
                    { key: "completed", label: `Terminés (${groupSummary.completedStudents})` },
                    { key: "waiting", label: `En attente (${groupSummary.waitingStudents})` },
                  ].map((option) => (
                    <button
                      key={option.key}
                      id={`workshop-status-${option.key}-button`}
                      type="button"
                      onClick={() => setStatusFilter(option.key)}
                      className={`rounded-full border px-2 py-0.5 transition-colors ${
                        statusFilter === option.key
                          ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="workshop-management-sort-selector"
                  className="text-[11px] font-semibold text-slate-500"
                >
                  Tri
                </label>
                <select
                  id="workshop-management-sort-selector"
                  value={sortMode}
                  onChange={(event) => setSortMode(event.target.value)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-400"
                >
                  <option value="default">Ordre par défaut</option>
                  <option value="waiting_first">En attente d'abord</option>
                  <option value="completed_first">Derniers terminés</option>
                  <option value="score_asc">Scores croissants</option>
                  <option value="score_desc">Scores décroissants</option>
                </select>
              </div>
            </div>

            {resultsError && (
              <p
                id="workshop-management-results-error"
                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700"
              >
                {resultsError}
              </p>
            )}
          </div>

          {visibleRows.length === 0 ? (
            <p
              id="workshop-management-empty-filter"
              className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white/40 px-3 py-2 text-xs text-slate-600"
            >
              Aucun élève ne correspond au filtre sélectionné.
            </p>
          ) : (
            <ul id="workshop-management-links-list" className="mt-3 space-y-2">
              {visibleRows.map(({ student, url, progress }) => {
                const studentName =
                  `${student.firstname || ""} ${student.name || ""}`.trim() || "Élève";
                const studentGroup = groups.find(
                  (g) => String(g.id) === String(student.group_id)
                );
                const studentGroupName = student.group_name || studentGroup?.name;
                const studentGroupColor =
                  studentGroup?.color || student.group_color || DEFAULT_GROUP_COLOR;
                const isTokenMissing = networkMode === "ngrok" && !url && loadingTokens;

                const isExpanded = Boolean(expandedStudentIds[student.id]);
                const hiddenAttemptsCount =
                  !isExpanded && progress.attempts.length > MAX_VISIBLE_WORKSHOP_ATTEMPTS
                    ? progress.attempts.length - MAX_VISIBLE_WORKSHOP_ATTEMPTS
                    : 0;
                const displayedAttempts =
                  hiddenAttemptsCount > 0
                    ? progress.attempts.slice(-MAX_VISIBLE_WORKSHOP_ATTEMPTS)
                    : progress.attempts;

                const selectedAttemptId = selectedAttemptByStudentId[student.id];
                const selectedAttempt =
                  selectedAttemptId !== null && selectedAttemptId !== undefined
                    ? progress.attempts.find(
                        (attempt, idx) =>
                          String(attempt.id ?? `idx-${idx}`) === String(selectedAttemptId)
                      ) || null
                    : null;

                const includeDateInTime = periodFilter === "all";
                const previousHistoricalCount = Math.max(
                  0,
                  progress.historicalAttemptCount - progress.attemptCount
                );

                return (
                  <li
                    id={`workshop-management-link-row-${student.id}`}
                    key={student.id}
                    className={`rounded-lg border p-2.5 transition-colors ${
                      progress.status === "completed"
                        ? "border-emerald-200/80 bg-white/90"
                        : "border-slate-200 bg-white/70"
                    }`}
                  >
                    <div className="grid items-center gap-2.5 md:grid-cols-[190px_minmax(0,1fr)_auto]">
                      {/* Identité élève */}
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p
                          id={`workshop-management-student-${student.id}`}
                          className="truncate text-xs sm:text-sm font-bold text-slate-800"
                        >
                          {studentName}
                        </p>
                        {activeGroupId === "ALL" && studentGroupName && (
                          <span
                            id={`workshop-management-group-badge-${student.id}`}
                            className="shrink-0 inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold"
                            style={getGroupBadgeStyle(studentGroupColor)}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: studentGroupColor }}
                            />
                            {studentGroupName}
                          </span>
                        )}
                      </div>

                      {/* Suivi de l'évolution de l'élève */}
                      <div
                        id={`workshop-management-progress-${student.id}`}
                        className="min-w-0 space-y-1"
                      >
                        {loadingResults && results.length === 0 ? (
                          <span className="text-[11px] italic text-slate-500 animate-pulse">
                            Chargement du suivi...
                          </span>
                        ) : progress.status === "waiting" ? (
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              id={`workshop-management-status-badge-${student.id}`}
                              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600"
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                              En attente
                            </span>
                            <span className="text-[11px] text-slate-500">
                              Aucun essai sur la période
                              {periodFilter !== "all" && previousHistoricalCount > 0 && (
                                <span className="ml-1 text-slate-400">
                                  ({previousHistoricalCount}{" "}
                                  {previousHistoricalCount > 1 ? "antérieurs" : "antérieur"})
                                </span>
                              )}
                            </span>
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                id={`workshop-management-status-badge-${student.id}`}
                                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700"
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                Terminé
                              </span>

                              {hiddenAttemptsCount > 0 && (
                                <button
                                  id={`workshop-management-expand-attempts-${student.id}`}
                                  type="button"
                                  onClick={() => toggleExpandAttempts(student.id)}
                                  className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-200"
                                  title={`Afficher les ${hiddenAttemptsCount} essais précédents`}
                                >
                                  +{hiddenAttemptsCount}
                                </button>
                              )}

                              {isExpanded &&
                                progress.attempts.length > MAX_VISIBLE_WORKSHOP_ATTEMPTS && (
                                  <button
                                    id={`workshop-management-collapse-attempts-${student.id}`}
                                    type="button"
                                    onClick={() => toggleExpandAttempts(student.id)}
                                    className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-200"
                                    title="Réduire l'historique des essais"
                                  >
                                    Réduire
                                  </button>
                                )}

                              <div
                                id={`workshop-management-timeline-${student.id}`}
                                className="flex flex-wrap items-center gap-1"
                              >
                                {displayedAttempts.map((attempt, index) => {
                                  const attemptKey = attempt.id ?? `idx-${index}`;
                                  const compactLevel = getCompactLevelLabel(
                                    attempt,
                                    selectedActivityContent
                                  );
                                  const fullLevel = getFullLevelLabel(
                                    attempt,
                                    selectedActivityContent
                                  );
                                  const timeText = formatAttemptTime(attempt.completed_at, {
                                    includeDate: includeDateInTime,
                                  });
                                  const isSelected =
                                    String(selectedAttemptId) === String(attemptKey);
                                  const tooltipParts = [
                                    fullLevel || null,
                                    `Score : ${formatScoreValue(attempt.score)}/20`,
                                    timeText ? `À ${timeText}` : null,
                                    attempt.game_state_summary || null,
                                  ].filter(Boolean);

                                  return (
                                    <React.Fragment key={attemptKey}>
                                      {index > 0 && (
                                        <span
                                          aria-hidden="true"
                                          className="text-[10px] font-bold text-slate-300"
                                        >
                                          →
                                        </span>
                                      )}
                                      <button
                                        id={`workshop-management-attempt-${student.id}-${attemptKey}`}
                                        type="button"
                                        onClick={() =>
                                          toggleSelectAttempt(student.id, attemptKey)
                                        }
                                        title={tooltipParts.join(" · ")}
                                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold transition-all ${getWorkshopScoreBadgeClasses(
                                          attempt.score
                                        )} ${
                                          isSelected
                                            ? "ring-2 ring-indigo-400 ring-offset-1"
                                            : "hover:brightness-95"
                                        }`}
                                      >
                                        {compactLevel && (
                                          <span className="opacity-80">{compactLevel} ·</span>
                                        )}
                                        <span>{formatScoreValue(attempt.score)}/20</span>
                                      </button>
                                    </React.Fragment>
                                  );
                                })}
                              </div>

                              {progress.trend && (
                                <span
                                  id={`workshop-management-trend-${student.id}`}
                                  className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-extrabold ${
                                    progress.trend.direction === "up"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : progress.trend.direction === "down"
                                        ? "bg-rose-50 text-rose-700"
                                        : "bg-slate-100 text-slate-600"
                                  }`}
                                  title="Évolution entre le premier et le dernier essai de la période"
                                >
                                  {progress.trend.direction === "up"
                                    ? `↗ +${formatScoreValue(progress.trend.delta)}`
                                    : progress.trend.direction === "down"
                                      ? `↘ ${formatScoreValue(progress.trend.delta)}`
                                      : "= 0"}
                                </span>
                              )}
                            </div>

                            <p
                              id={`workshop-management-meta-${student.id}`}
                              className="text-[11px] text-slate-500"
                            >
                              {progress.attemptCount}{" "}
                              {progress.attemptCount > 1 ? "essais" : "essai"}
                              {progress.latestCompletedAt && (
                                <>
                                  {" · "}
                                  Dernier :{" "}
                                  {formatAttemptTime(progress.latestCompletedAt, {
                                    includeDate: includeDateInTime,
                                  })}
                                </>
                              )}
                              {progress.attemptCount > 1 && progress.bestScore !== null && (
                                <>
                                  {" · "}
                                  Meilleur : {formatScoreValue(progress.bestScore)}/20
                                </>
                              )}
                            </p>

                            {selectedAttempt && (
                              <div
                                id={`workshop-management-attempt-detail-${student.id}`}
                                className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-indigo-100 bg-indigo-50/60 px-2.5 py-1.5 text-[11px] text-slate-700"
                              >
                                <div className="space-y-0.5">
                                  <p className="font-semibold text-slate-800">
                                    {getFullLevelLabel(selectedAttempt, selectedActivityContent)
                                      ? `${getFullLevelLabel(
                                          selectedAttempt,
                                          selectedActivityContent
                                        )} — `
                                      : ""}
                                    {formatScoreValue(selectedAttempt.score)}/20
                                    {selectedAttempt.completed_at && (
                                      <span className="ml-1.5 font-normal text-slate-500">
                                        (
                                        {formatAttemptTime(selectedAttempt.completed_at, {
                                          includeDate: true,
                                        })}
                                        )
                                      </span>
                                    )}
                                  </p>
                                  {selectedAttempt.game_state_summary && (
                                    <p className="text-slate-600">
                                      {selectedAttempt.game_state_summary}
                                    </p>
                                  )}
                                </div>

                                {selectedAttempt.screenshot_path && (
                                  <a
                                    href={`${screenshotBaseUrl}/${selectedAttempt.screenshot_path}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-2 py-0.5 font-semibold text-indigo-700 hover:bg-indigo-50"
                                  >
                                    Voir la capture
                                  </a>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Actions conservées */}
                      <div
                        id={`workshop-management-actions-${student.id}`}
                        className="flex items-center gap-1.5 justify-self-end"
                      >
                        {isTokenMissing && (
                          <span className="text-[11px] italic text-slate-400 animate-pulse">
                            Jeton...
                          </span>
                        )}
                        <button
                          id={`workshop-management-copy-${student.id}`}
                          type="button"
                          disabled={!url}
                          onClick={() => handleCopy(url, student)}
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                          title="Copier l'URL"
                        >
                          <CopyIcon />
                          Copier
                        </button>
                        <button
                          id={`workshop-management-open-${student.id}`}
                          type="button"
                          disabled={!url}
                          data-workshop-url={url || ""}
                          onClick={() => handleOpen(url)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                          title="Ouvrir l'URL"
                        >
                          <ExternalLinkIcon />
                          Ouvrir l'URL
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {showMessage && message && (
        <div
          id="workshop-management-message"
          className={`mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 transition-opacity duration-500 ${
            fadeMessage ? "opacity-0" : "opacity-100"
          }`}
        >
          {message}
        </div>
      )}
    </section>
  );
};

export default WorkshopManagementPanel;
