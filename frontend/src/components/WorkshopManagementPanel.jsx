import React, { useEffect, useMemo, useState } from "react";
import { CopyIcon, ExternalLinkIcon } from "./ActionIcons";
import useAutoDismissMessage from "../hooks/useAutoDismissMessage";
import { DEFAULT_GROUP_COLOR, getGroupBadgeStyle } from "../utils/groupColors";
import { API_URL } from "../config/api";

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

  const groupStudents = useMemo(() => {
    if (groupStudentsProp !== undefined) return groupStudentsProp;
    return computeWorkshopGroupStudents(students, groups, activeGroupId);
  }, [groupStudentsProp, students, groups, activeGroupId]);

  const [message, setMessage] = useState("");
  const { show: showMessage, fade: fadeMessage } = useAutoDismissMessage(message, setMessage);
  const [networkMode, setNetworkMode] = useState(defaultNetworkMode); // "ngrok" | "local"
  const [tokensByStudentId, setTokensByStudentId] = useState({});
  const [loadingTokens, setLoadingTokens] = useState(false);

  const ngrokPublicUrl = normalizePublicUrl(import.meta.env.VITE_NGROK_PUBLIC_URL || "");
  const isReady = Boolean(selectedClass?.id && selectedGroup?.id && selectedActivity?.id);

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

  const activeActivities = useMemo(
    () => activities.filter((activity) => !activity.status || activity.status === "Active"),
    [activities]
  );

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
            Atelier: liens focus par élève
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
          Sélectionnez un groupe de la classe pour générer les URLs.
        </p>
      ) : !selectedActivity?.id ? (
        <p
          id="workshop-management-empty-activity"
          className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white/30 px-3 py-2 text-xs text-slate-600"
        >
          Sélectionnez une activité active pour générer les URLs focus.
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
        <ul id="workshop-management-links-list" className="mt-3 space-y-2">
          {studentLinks.map(({ student, url }) => {
            const studentName = `${student.firstname || ""} ${student.name || ""}`.trim() || "Élève";
            const studentGroup = groups.find((g) => String(g.id) === String(student.group_id));
            const studentGroupName = student.group_name || studentGroup?.name;
            const studentGroupColor =
              studentGroup?.color || student.group_color || DEFAULT_GROUP_COLOR;
            const isTokenMissing = networkMode === "ngrok" && !url && loadingTokens;

            return (
              <li
                id={`workshop-management-link-row-${student.id}`}
                key={student.id}
                className="rounded-lg border border-slate-200 bg-white/70 p-2.5"
              >
                <div className="grid items-center gap-2 md:grid-cols-[180px_minmax(0,1fr)_auto]">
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

                  {isTokenMissing ? (
                    <div className="text-[11px] text-slate-500 italic animate-pulse">
                      Génération du jeton sécurisé...
                    </div>
                  ) : (
                    <a
                      id={`workshop-management-url-${student.id}`}
                      href={url || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate rounded-sm border border-slate-200 bg-white px-2 py-1 text-[11px] sm:text-xs text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                      title={url}
                    >
                      {url}
                    </a>
                  )}

                  <div
                    id={`workshop-management-actions-${student.id}`}
                    className="flex items-center gap-1.5 justify-self-end"
                  >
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
