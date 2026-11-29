import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import * as htmlToImage from 'html-to-image';
import ActivityContainer from "../activities/ActivityContainer";
import { API_URL } from "../config/api";
import {
  fetchGroupsByClass,
  loadActivitiesIntoState,
  loadClassesIntoState,
  loadStudentsIntoState,
} from "../utils/dataLoaders";
import StudentPanel from "../components/StudentPanel";
import LeaderboardPanel from "../components/LeaderboardPanel";
import { DISCIPLINE_CONFIG, FIXED_DISCIPLINES } from "../utils/activityDiscipline";
import { DEFAULT_GROUP_COLOR, getGroupBadgeStyle } from "../utils/groupColors";
import { isExternalHost } from "../utils/networkEnvironment";

const DEFAULT_ACTIVITY_CONTENT = {};
const HEADER_COLLAPSE_DELAY = 5000;
const VIEW_BACKGROUND_ICON = `${import.meta.env.BASE_URL}images/favicon_io/favicon.png`;
const MAX_ACTIVITY_LIST_HEIGHT = "max-h-85"; // pixels

const StudentView = () => {
  const [classes, setClasses] = useState([]);
  const [groups, setGroups] = useState([]);
  const [activities, setActivities] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [selectedActivityId, setSelectedActivityId] = useState("");
  const [openDisciplineDropdown, setOpenDisciplineDropdown] = useState("");
  const disciplineDropdownRef = useRef(null);
  const [students, setStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [activityContentOverride, setActivityContentOverride] = useState(null);
  const [preferredLevelByActivityId, setPreferredLevelByActivityId] = useState({});
  const [scoresByStudentId, setScoresByStudentId] = useState({});
  const [activityRunToken, setActivityRunToken] = useState(0);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const [focusedModeError, setFocusedModeError] = useState("");
  const [focusSession, setFocusSession] = useState(null);
  const [focusSessionLoading, setFocusSessionLoading] = useState(false);
  const location = useLocation();

  const focusToken = useMemo(
    () => new URLSearchParams(location.search).get("focusToken")?.trim() || "",
    [location.search]
  );

  const focusedModeParams = useMemo(() => {
    const searchParams = new URLSearchParams(location.search);
    const classId = String(searchParams.get("classId") || "").trim();
    const groupId = String(searchParams.get("groupId") || "").trim();
    const activityId = String(searchParams.get("activityId") || "").trim();
    const studentId = String(searchParams.get("studentId") || "").trim();

    const values = { classId, groupId, activityId, studentId };
    const hasAny = Object.values(values).some(Boolean);
    const missingParams = Object.entries(values)
      .filter(([, value]) => !value)
      .map(([key]) => key);

    return {
      ...values,
      hasAny,
      missingParams,
      hasAllRequired: missingParams.length === 0,
    };
  }, [location.search]);

  const isFocusedMode = Boolean(focusToken) || focusedModeParams.hasAny;

  const selectedActivity =
    focusSession?.activity
    || activities.find((a) => String(a.id) === String(selectedActivityId))
    || null;

  const parsedSelectedActivityContent = useMemo(() => {
    if (!selectedActivity) {
      return DEFAULT_ACTIVITY_CONTENT;
    }
    try {
      if (typeof selectedActivity.content === "string" && selectedActivity.content.trim() !== "") {
        return JSON.parse(selectedActivity.content);
      } else if (selectedActivity.content && typeof selectedActivity.content === "object") {
        return selectedActivity.content;
      }
    } catch {
      return DEFAULT_ACTIVITY_CONTENT;
    }
    return DEFAULT_ACTIVITY_CONTENT;
  }, [selectedActivity]);

  const currentActivityContent = useMemo(() => {
    if (
      activityContentOverride &&
      String(activityContentOverride.activityId) === String(selectedActivityId)
    ) {
      return activityContentOverride.content;
    }
    return parsedSelectedActivityContent;
  }, [activityContentOverride, selectedActivityId, parsedSelectedActivityContent]);
  const selectedClass = classes.find((cls) => String(cls.id) === String(selectedClassId)) || null;
  const selectedGroup = groups.find((group) => String(group.id) === String(selectedGroupId)) || null;
  const focusedClassName =
    focusSession?.className
    || selectedClass?.name
    || classes.find((cls) => String(cls.id) === String(selectedStudent?.class_id))?.name
    || "-";
  const focusedGroup =
    selectedGroup
    || groups.find((group) => String(group.id) === String(selectedStudent?.group_id))
    || null;
  const focusedGroupName =
    focusSession?.groupName
    || focusedGroup?.name
    || selectedStudent?.group_name
    || "-";
  const focusedGroupColor =
    focusSession?.groupColor
    || focusedGroup?.color
    || selectedStudent?.group_color
    || DEFAULT_GROUP_COLOR;
  const activeActivities = activities.filter((a) => !a.status || a.status === "Active");
  const hasAutreActivities = activeActivities.some(
    (a) => !a.discipline || !FIXED_DISCIPLINES.includes(a.discipline)
  );
  const activitiesByDiscipline = useMemo(() => {
    const byDisc = {};
    FIXED_DISCIPLINES.forEach((disc) => {
      byDisc[disc] = activeActivities
        .filter((a) => a.discipline === disc)
        .sort((a, b) => a.title.localeCompare(b.title));
    });
    byDisc["Autres"] = activeActivities
      .filter((a) => !a.discipline || !FIXED_DISCIPLINES.includes(a.discipline))
      .sort((a, b) => a.title.localeCompare(b.title));
    return byDisc;
  }, [activeActivities]);

  useEffect(() => {
    if (focusToken) return;
    loadClassesIntoState(setClasses);
    loadStudentsIntoState(setStudents);
    loadActivitiesIntoState(setActivities);
  }, [focusToken]);

  useEffect(() => {
    if (!focusToken) return;

    setIsDemoMode(false);
    setHeaderCollapsed(true);
    setOpenDisciplineDropdown("");
    setFocusSessionLoading(true);
    setFocusedModeError("");

    fetch(`${API_URL}/focus/session?token=${encodeURIComponent(focusToken)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Jeton de session Focus invalide ou expiré.");
        }
        setFocusSession(data);
        setSelectedStudent({
          ...data.student,
          group_name: data.groupName,
          group_color: data.groupColor,
        });
        setSelectedActivityId(String(data.activity.id));
        setActivities([data.activity]);
        setSelectedClassId(String(data.student.class_id));
        setSelectedGroupId(String(data.student.group_id));
      })
      .catch((err) => {
        setSelectedStudent(null);
        setFocusedModeError(err.message || "Erreur lors du chargement de la session atelier.");
      })
      .finally(() => {
        setFocusSessionLoading(false);
      });
  }, [focusToken]);

  useEffect(() => {
    const requestedClassId = new URLSearchParams(location.search).get("selectedClassId");
    if (
      requestedClassId
      && classes.some((cls) => String(cls.id) === requestedClassId)
    ) {
      setSelectedClassId(requestedClassId);
    }
  }, [classes, location.search]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (disciplineDropdownRef.current && !disciplineDropdownRef.current.contains(event.target)) {
        setOpenDisciplineDropdown("");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isFocusedMode || focusToken) {
      if (!isFocusedMode) {
        setFocusedModeError("");
      }
      return;
    }

    setIsDemoMode(false);
    setHeaderCollapsed(true);
    setOpenDisciplineDropdown("");
    setSelectedClassId(focusedModeParams.classId);
    setSelectedGroupId(focusedModeParams.groupId);
    setSelectedActivityId(focusedModeParams.activityId);
  }, [
    focusToken,
    focusedModeParams.activityId,
    focusedModeParams.classId,
    focusedModeParams.groupId,
    isFocusedMode,
  ]);

  useEffect(() => {
    if (focusToken) return;

    if (!selectedClassId) {
      setGroups([]);
      setSelectedGroupId("");
      return;
    }

    setLoadingGroups(true);
    fetchGroupsByClass(selectedClassId)
      .then((data) => {
        setGroups(data);
        setSelectedGroupId((prev) =>
          data.some((group) => String(group.id) === String(prev)) ? prev : ""
        );
      })
      .catch(() => {
        setGroups([]);
        setSelectedGroupId("");
      })
      .finally(() => setLoadingGroups(false));
  }, [selectedClassId]);

  useEffect(() => {
    if (!isFocusedMode || focusToken) {
      if (!isFocusedMode) {
        setFocusedModeError("");
      }
      return;
    }

    if (!focusedModeParams.hasAllRequired) {
      setSelectedStudent(null);
      setFocusedModeError(
        `Lien incomplet: paramètres URL manquants (${focusedModeParams.missingParams.join(", ")}).`
      );
      return;
    }

    if (loadingGroups) {
      return;
    }

    const targetClass = classes.find((cls) => String(cls.id) === focusedModeParams.classId);
    if (!targetClass) {
      setSelectedStudent(null);
      setFocusedModeError("Mode ciblé invalide: classe introuvable.");
      return;
    }

    const targetGroup = groups.find((group) => String(group.id) === focusedModeParams.groupId);
    if (!targetGroup) {
      setSelectedStudent(null);
      setFocusedModeError("Mode ciblé invalide: groupe introuvable pour cette classe.");
      return;
    }

    const targetActivity = activities.find(
      (activity) => String(activity.id) === focusedModeParams.activityId
    );
    if (!targetActivity) {
      setSelectedStudent(null);
      setFocusedModeError("Mode ciblé invalide: activité introuvable.");
      return;
    }

    const targetStudent = students.find(
      (student) => String(student.id) === focusedModeParams.studentId
    );
    if (!targetStudent) {
      setSelectedStudent(null);
      setFocusedModeError("Mode ciblé invalide: élève introuvable.");
      return;
    }

    if (
      String(targetStudent.class_id) !== focusedModeParams.classId
      || String(targetStudent.group_id) !== focusedModeParams.groupId
    ) {
      setSelectedStudent(null);
      setFocusedModeError("Mode ciblé invalide: l'élève ne correspond pas à la classe ou au groupe demandés.");
      return;
    }

    setFocusedModeError("");
    setSelectedStudent((previousStudent) =>
      String(previousStudent?.id) === String(targetStudent.id) ? previousStudent : targetStudent
    );
  }, [
    activities,
    classes,
    focusToken,
    focusedModeParams.activityId,
    focusedModeParams.classId,
    focusedModeParams.groupId,
    focusedModeParams.hasAllRequired,
    focusedModeParams.missingParams,
    focusedModeParams.studentId,
    groups,
    isFocusedMode,
    loadingGroups,
    students,
  ]);

  const filteredStudents = useMemo(() => {
    if (focusToken && selectedStudent) {
      return [selectedStudent];
    }

    return students.filter((student) => {
      if (!selectedClassId || String(student.class_id) !== String(selectedClassId)) {
        return false;
      }

      if (!selectedGroupId) {
        return true;
      }

      return String(student.group_id) === String(selectedGroupId);
    });
  }, [focusToken, selectedStudent, students, selectedClassId, selectedGroupId]);

  const selectedStudentStillVisible = selectedStudent
    ? filteredStudents.some((student) => String(student.id) === String(selectedStudent.id))
    : false;

  useEffect(() => {
    if (focusToken) return;

    if (isDemoMode || !selectedClassId) {
      setSelectedStudent(null);
      return;
    }

    if (selectedStudent && !selectedStudentStillVisible) {
      setSelectedStudent(null);
    }
  }, [focusToken, isDemoMode, selectedClassId, selectedGroupId, selectedStudent, selectedStudentStillVisible]);

  const allStudentsCompleted =
    isFocusedMode
      ? Boolean(selectedStudent) && Boolean(selectedActivityId) && !focusedModeError
      : !isDemoMode
      && Boolean(selectedClassId)
      && Boolean(selectedActivityId)
      && filteredStudents.length > 0
      && filteredStudents.every((student) => scoresByStudentId[student.id] !== undefined);

  const focusedActivityCompleted =
    Boolean(selectedStudent) && scoresByStudentId[selectedStudent.id] !== undefined;

  const handleResetStudentRound = () => {
    if (isFocusedMode) {
      if (!selectedStudent) {
        setScoresByStudentId({});
        setActivityRunToken((previousToken) => previousToken + 1);
        return false;
      }

      setScoresByStudentId((previousScores) => {
        const nextScores = { ...previousScores };
        delete nextScores[selectedStudent.id];
        return nextScores;
      });
      return false;
    }

    setSelectedStudent(null);
    setScoresByStudentId({});
    return true;
  };

  useEffect(() => {
    setActivityContentOverride(null);
    if (!isFocusedMode) {
      setSelectedStudent(null);
    }
    setScoresByStudentId({});
    setActivityRunToken(0);
  }, [isFocusedMode, selectedActivityId]);

  useEffect(() => {
    if (selectedActivityId || isDemoMode || isFocusedMode) {
      const timer = setTimeout(() => {
        setHeaderCollapsed(true);
      }, HEADER_COLLAPSE_DELAY);
      return () => clearTimeout(timer);
    }
  }, [isFocusedMode, selectedActivityId, isDemoMode]);


  const leaderboard = filteredStudents
    .filter((student) => scoresByStudentId[student.id] !== undefined)
    .map((student) => ({
      ...student,
      score: scoresByStudentId[student.id],
    }))
    .sort((a, b) => b.score - a.score);

  const handleStudentClick = (student) => {
    if (isDemoMode || isFocusedMode || scoresByStudentId[student.id] !== undefined) return;
    setSelectedStudent(student);
  };

  const handleActivityComplete = async (scoreOrPayload, completionMeta = {}) => {
    if (isDemoMode || !selectedStudent || !selectedActivityId) return;

    // Wait a brief moment to let React re-render the DOM (e.g. closing modals, turning inputs to divs)
    await new Promise((resolve) => setTimeout(resolve, 150));

    // Capture d'écran de l'activité
    let screenshotBase64 = null;
    try {
      const element = document.getElementById("activity-container");
      if (element) {
        // Detect Firefox (Gecko) — its foreignObject/canvas pipeline is stricter,
        // especially on Android tablets where it often produces blank images.
        const isFirefox = /firefox|FxiOS/i.test(navigator.userAgent);

        // html-to-image uses SVG foreignObject which is sensitive to CORS.
        // We configure it to skip external resources and retry on failure.
        const captureOptions = {
          cacheBust: true,
          style: { transform: 'scale(1)', transformOrigin: 'top left' },
          // Firefox Android: reduce canvas memory pressure and skip font inlining
          // that causes tainted canvas / blank image issues
          pixelRatio: isFirefox ? 1 : undefined,
          skipFonts: isFirefox,
          // Ignore cross-origin images/resources that taint the canvas
          filter: (node) => {
            // Skip external link[rel=stylesheet] (Google Fonts, etc.)
            if (node.tagName === 'LINK' && node.rel === 'stylesheet' && node.href && !node.href.startsWith(window.location.origin)) {
              return false;
            }
            return true;
          },
          // Replace images that fail to load (CORS errors) with a transparent pixel
          imagePlaceholder: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
        };

        // First attempt
        screenshotBase64 = await htmlToImage.toPng(element, captureOptions);

        // html-to-image sometimes returns an empty/blank image on first call
        // due to lazy-loaded fonts; retry once if the result is suspiciously small
        if (screenshotBase64 && screenshotBase64.length < 1000) {
          await new Promise((r) => setTimeout(r, 200));
          screenshotBase64 = await htmlToImage.toPng(element, captureOptions);
        }

        // Firefox on Android may still produce a blank PNG despite no error thrown.
        // Detect blank images: a valid capture of an activity is always > 5 KB.
        if (isFirefox && screenshotBase64 && screenshotBase64.length < 5000) {
          console.warn("Capture PNG trop petite sur Firefox, tentative SVG...");
          screenshotBase64 = null; // force SVG fallback below
          throw new Error("Firefox blank PNG fallback");
        }
      }
    } catch (e) {
      console.error("Erreur lors de la capture d'écran:", e);
      // Fallback: if toPng fails entirely (CORS tainted canvas / Firefox blank),
      // try toSvg which doesn't need canvas and works on all browsers
      try {
        const element = document.getElementById("activity-container");
        if (element) {
          screenshotBase64 = await htmlToImage.toSvg(element, {
            style: { transform: 'scale(1)', transformOrigin: 'top left' },
            skipFonts: true,
            filter: (node) => {
              if (node.tagName === 'LINK' && node.rel === 'stylesheet' && node.href && !node.href.startsWith(window.location.origin)) {
                return false;
              }
              return true;
            },
          });
        }
      } catch (e2) {
        console.error("Erreur lors de la capture d'écran (fallback SVG):", e2);
      }
    }

    const payload =
      scoreOrPayload && typeof scoreOrPayload === "object"
        ? scoreOrPayload
        : { score: scoreOrPayload, ...completionMeta };

    const numericScore = Number(payload.score);
    if (!Number.isFinite(numericScore)) return;

    const studentId = selectedStudent.id;
    const activityLevel = String(payload.levelKey || "").trim() || null;
    const activityLevelLabel = String(payload.levelLabel || "").trim() || null;

    if (activityLevel) {
      setPreferredLevelByActivityId((prev) => ({
        ...prev,
        [selectedActivityId]: activityLevel,
      }));
    }

    setScoresByStudentId((prev) => ({
      ...prev,
      [studentId]: numericScore,
    }));

    try {
      await fetch(`${API_URL}/results`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: studentId,
          activity_id: Number(selectedActivityId),
          score: numericScore,
          activity_level: activityLevel,
          activity_level_label: activityLevelLabel,
          completed_at: new Date().toISOString(),
          game_state: payload.game_state || null,
          game_state_summary: payload.game_state_summary || null,
          screenshot: screenshotBase64,
          focus_token: focusToken || undefined,
        }),
      });
    } catch (err) {
      console.error("Erreur lors de l'enregistrement du résultat:", err);
    }
  };

  const handleActivityContentChange = async (nextContent) => {
    const normalizedNextContent =
      nextContent && typeof nextContent === "object" && !Array.isArray(nextContent)
        ? nextContent
        : DEFAULT_ACTIVITY_CONTENT;

    setActivityContentOverride({
      activityId: String(selectedActivity?.id || selectedActivityId),
      content: normalizedNextContent,
    });

    if (!selectedActivity?.id || isFocusedMode || isExternalHost()) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/activities/${selectedActivity.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: selectedActivity.title || "Activité",
          description: selectedActivity.description || "",
          content: normalizedNextContent,
          status: selectedActivity.status || "Active",
          js_file: selectedActivity.js_file || null,
          discipline: selectedActivity.discipline || null,
          category: selectedActivity.category || null,
        }),
      });

      if (!response.ok) {
        throw new Error("Impossible d'enregistrer les paramètres de l'activité.");
      }

      setActivities((previousActivities) =>
        previousActivities.map((activity) =>
          String(activity.id) === String(selectedActivity.id)
            ? {
              ...activity,
              content: normalizedNextContent,
            }
            : activity
        )
      );
    } catch (error) {
      console.error("Erreur lors de la mise à jour du contenu de l'activité:", error);
    }
  };

  const effectiveActivityContent = useMemo(() => {
    const preferredLevel = String(preferredLevelByActivityId[selectedActivityId] || "").trim();
    if (!preferredLevel) {
      return currentActivityContent;
    }

    const baseContent =
      currentActivityContent && typeof currentActivityContent === "object" && !Array.isArray(currentActivityContent)
        ? currentActivityContent
        : DEFAULT_ACTIVITY_CONTENT;

    return {
      ...baseContent,
      defaultLevel: preferredLevel,
    };
  }, [currentActivityContent, preferredLevelByActivityId, selectedActivityId]);

  const StudentIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
      <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z" />
      <path d="M2 21a10 10 0 0 1 20 0H2Z" />
    </svg>
  );

  if (isExternalHost() && !focusToken) {
    return (
      <main
        id="external-focus-required"
        className="flex min-h-screen items-center justify-center bg-slate-100 p-4"
      >
        <div className="max-w-md w-full rounded-2xl bg-white p-6 sm:p-8 shadow-xl border border-slate-200 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600 text-2xl font-black">
            📱
          </div>
          <h1 className="text-xl font-extrabold text-slate-800">
            Mode Atelier - Tablette
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Cette tablette est connectée via le tunnel atelier. Aucun exercice ciblé n'a été spécifié.
          </p>
          <p className="text-xs text-slate-500">
            Veuillez ouvrir le lien d'activité complet transmis par votre enseignant.
          </p>
        </div>
      </main>
    );
  }

  if (focusSessionLoading) {
    return (
      <main
        id="focus-session-loading"
        className="flex min-h-screen items-center justify-center bg-slate-50 p-4"
      >
        <div className="flex flex-col items-center gap-3 text-slate-600 font-semibold">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <span>Chargement de votre activité...</span>
        </div>
      </main>
    );
  }

  return (
    <div id="student-view-root" style={{ "--view-background-icon": `url(${VIEW_BACKGROUND_ICON})` }} className="min-h-screen animate-in fade-in duration-700 px-1 pt-2 pb-0 flex flex-col" onContextMenu={(e) => e.preventDefault()}>
      <div className="flex w-full flex-1 flex-col items-center">

        {/* Header Glassy Unifié - Version Compacte */}
        {isFocusedMode ? (
          <header id="student-header" className="glass-panel sticky top-3 z-50 w-full mb-2 px-3 py-2 sm:px-4 grid grid-cols-1 gap-2 md:grid-cols-[1fr_1.2fr_1fr] items-center">
            <div id="student-title-block" className="flex flex-col min-w-0 items-start text-left justify-center my-auto">
              <h1 id="student-view-title" className="text-sm sm:text-base font-extrabold text-slate-800 tracking-tight m-0 p-0 inline-flex items-center leading-tight">
                Espace Élève
              </h1>
              <span id="student-active-activity-label" className="text-[10px] sm:text-xs text-slate-500 font-semibold truncate leading-tight">
                {selectedActivity?.title || "Choisir une activité"}
              </span>
            </div>

            <div id="student-focused-student-name" className="min-w-0 text-center text-base sm:text-lg md:text-xl font-extrabold text-indigo-700 truncate leading-tight">
              {selectedStudent
                ? `${selectedStudent.firstname || ""} ${selectedStudent.name || ""}`.trim()
                : "Élève ciblé"}
            </div>

            <div id="student-focused-student-meta" className="flex flex-col min-w-0 items-start md:items-end text-left md:text-right gap-1">
              <span id="student-focused-class" className="text-[11px] sm:text-xs text-slate-700 font-bold truncate leading-tight w-full md:w-auto">
                Classe: {focusedClassName}
              </span>
              <span
                id="student-focused-group"
                className="inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[10px] sm:text-xs font-semibold leading-tight shrink-0 self-start md:self-end"
                style={getGroupBadgeStyle(focusedGroupColor)}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: focusedGroupColor }}
                />
                {focusedGroupName}
              </span>
            </div>
          </header>
        ) : (headerCollapsed ? (
          <button
            id="student-logo-collapsed"
            type="button"
            onClick={() => setHeaderCollapsed(false)}
            title="Afficher les contrôles"
            className={`fixed top-3 right-3 z-50 h-8 w-8 rounded-xl flex items-center justify-center text-white shadow-md transition-colors ${isDemoMode
              ? "bg-orange-500 shadow-orange-200 hover:bg-orange-600"
              : "bg-indigo-600 shadow-indigo-200 hover:bg-indigo-700"
              }`}
          >
            <StudentIcon />
          </button>
        ) : (
          <header id="student-header" className="glass-panel sticky top-3 z-50 w-full mb-4 px-3 py-2 sm:px-4 flex flex-col lg:flex-row items-center gap-3 justify-between">

            {/* Title Block */}
            <div className="flex items-center gap-3 self-start lg:self-auto min-w-0 w-full lg:w-auto">
              <div id="student-title-block" className="flex flex-col min-w-0 items-start justify-center my-auto">
                <h1 id="student-view-title" className="text-sm sm:text-base font-extrabold text-slate-800 tracking-tight m-0 p-0 inline-flex items-center leading-tight text-left">
                  Espace Élève
                </h1>
                <span id="student-active-activity-label" className="text-[10px] sm:text-xs text-slate-500 font-semibold truncate leading-tight text-left">
                  {selectedActivity?.title || "Choisir une activité"}
                </span>
              </div>
            </div>

            <div id="student-controls" className="flex flex-wrap lg:flex-nowrap items-center gap-2 w-full lg:w-auto justify-end">
              {/* Groupe Classe/Groupe */}
              <div id="student-grouping-controls" className="flex gap-2 flex-1 sm:flex-initial">
                <div className="relative group flex-1 sm:w-32">
                  <select
                    id="student-class-selector"
                    value={selectedClassId}
                    onChange={(e) => {
                      setSelectedClassId(e.target.value);
                      setSelectedGroupId("");
                    }}
                    className="w-full border border-slate-200 bg-white/60 backdrop-blur-xs rounded-lg px-2 py-1.5 text-xs font-semibold focus:ring-2 focus:ring-indigo-400 appearance-none cursor-pointer"
                  >
                    <option value="">Classe</option>
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>{cls.name}</option>
                    ))}
                  </select>
                </div>

                <div className="relative group flex-1 sm:w-28">
                  <select
                    id="student-group-selector"
                    value={selectedGroupId}
                    onChange={(e) => setSelectedGroupId(e.target.value)}
                    disabled={!selectedClassId || loadingGroups}
                    className="w-full border border-slate-200 bg-white/60 backdrop-blur-xs rounded-lg px-2 py-1.5 text-xs font-semibold focus:ring-2 focus:ring-indigo-400 appearance-none cursor-pointer disabled:opacity-50"
                  >
                    <option value="">Groupes</option>
                    {groups.map((group) => (
                      <option key={group.id} value={group.id}>{group.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Groupe Discipline/Activité – menus déroulants par discipline */}
              <div id="student-activity-controls" ref={disciplineDropdownRef} className="flex gap-1 flex-wrap justify-end flex-1 sm:flex-initial">
                {[...FIXED_DISCIPLINES, ...(hasAutreActivities ? ["Autres"] : [])].map((disc) => {
                  const cfg = DISCIPLINE_CONFIG[disc];
                  const discActivities = activitiesByDiscipline[disc] || [];
                  const isOpen = openDisciplineDropdown === disc;
                  const hasSelectedInDisc = discActivities.some((a) => String(a.id) === String(selectedActivityId));
                  return (
                    <div key={disc} className="relative">
                      <button
                        id={`student-discipline-btn-${disc.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-")}`}
                        type="button"
                        onClick={() => setOpenDisciplineDropdown(isOpen ? "" : disc)}
                        className={`px-2 py-1 rounded-lg text-xs font-bold border transition-all shrink-0 flex items-center gap-1 ${hasSelectedInDisc || isOpen ? cfg.active : cfg.inactive
                          }`}
                      >
                        {disc}
                        {hasSelectedInDisc && !isOpen && (
                          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 shrink-0" />
                        )}
                        <svg className={`w-2.5 h-2.5 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 1l4 4 4-4" /></svg>
                      </button>
                      {isOpen && (
                        <div
                          id={`student-discipline-dropdown-${disc.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-")}`}
                          className={`absolute right-0 top-full mt-1.5 z-200 rounded-xl shadow-xl min-w-[250px] ${MAX_ACTIVITY_LIST_HEIGHT} overflow-y-auto py-1 ${cfg.dropdown}`}
                        >
                          {discActivities.length === 0 ? (
                            <p className="px-3 py-2 text-xs text-slate-400 italic">Aucune activité</p>
                          ) : (
                            discActivities.map((activity) => (
                              <button
                                key={activity.id}
                                id={`student-activity-item-${activity.id}`}
                                type="button"
                                onClick={() => {
                                  setSelectedActivityId(String(activity.id));
                                  setOpenDisciplineDropdown("");
                                }}
                                className={`w-full text-left px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${String(activity.id) === String(selectedActivityId)
                                  ? cfg.itemSelected
                                  : cfg.item
                                  }`}
                              >
                                {activity.title}
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Mode Démo Toggle */}
              <button
                id="student-demo-mode-toggle"
                type="button"
                onClick={() => setIsDemoMode(!isDemoMode)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${isDemoMode
                  ? "bg-amber-100 text-amber-700 border border-amber-200 shadow-xs"
                  : "bg-white/60 text-slate-600 border border-slate-200 hover:bg-white"
                  }`}
              >
                <div className={`w-1.5 h-1.5 rounded-full ${isDemoMode ? "bg-amber-500 animate-pulse" : "bg-slate-300"}`}></div>
                Mode Démo
              </button>

              {/* Logo Button */}
              <button
                id="student-logo"
                type="button"
                onClick={() => setHeaderCollapsed(true)}
                title="Masquer les contrôles"
                className={`h-8 w-8 rounded-xl flex items-center justify-center text-white shadow-md shrink-0 transition-colors cursor-pointer ${isDemoMode
                  ? "bg-orange-500 shadow-orange-200 hover:bg-orange-600"
                  : "bg-indigo-600 shadow-indigo-200 hover:bg-indigo-700"
                  }`}
              >
                <StudentIcon />
              </button>
            </div>
          </header>
        ))}

        <div
          id="student-view-main-layout"
          className={`sticky bottom-0 z-10 grid w-full grid-cols-1 items-stretch gap-1 ${headerCollapsed ? "mt-0 flex-1 h-full" : "mt-auto"} ${isDemoMode || isFocusedMode ? "lg:grid-cols-1" : "lg:grid-cols-[130px_minmax(0,1fr)_140px]"
            }`}
        >
          {!isDemoMode && !isFocusedMode && (
            <div id="student-view-students-panel" className="w-full min-w-0 self-stretch">
              <StudentPanel
                students={filteredStudents}
                selectedStudent={selectedStudent}
                scoresByStudentId={scoresByStudentId}
                selectedGroup={selectedGroup}
                onStudentClick={handleStudentClick}
                selectedClassId={selectedClassId}
                selectedActivityId={selectedActivityId}
              />
            </div>
          )}

          <div
            id="student-view-activity-panel"
            className={`w-full min-w-0 ${headerCollapsed ? "flex-1 flex flex-col h-full" : ""} ${isFocusedMode && !focusedActivityCompleted ? "focused-mode-hide-restart" : ""}`}
          >
            {isFocusedMode && focusedModeError ? (
              <div id="student-focused-mode-error" className="rounded-xl bg-red-50 p-4 text-red-700 shadow-sm border border-red-200">
                {focusedModeError}
              </div>
            ) : !selectedActivityId ? (
              <div className="rounded-xl bg-white p-4 text-gray-500 shadow-sm">
                Sélectionnez une activité active pour commencer.
              </div>
            ) : isDemoMode ? (
              <div className={`space-y-3 ${headerCollapsed ? "flex-1 flex flex-col h-full" : ""}`}>
                <ActivityContainer
                  key={`demo-${selectedActivityId}-${activityRunToken}`}
                  student={null}
                  content={effectiveActivityContent}
                  activityJsFile={selectedActivity?.js_file}
                  onComplete={() => { }}
                  activityProps={{
                    activityId: Number(selectedActivityId),
                    isFocusedMode,
                    onContentChange: handleActivityContentChange,
                  }}
                />
              </div>
            ) : selectedStudent ? (
              <div className={`space-y-2.5 ${headerCollapsed ? "flex-1 flex flex-col h-full" : ""}`}>
                <ActivityContainer
                  key={`${selectedStudent.id}-${selectedActivityId}-${activityRunToken}`}
                  student={selectedStudent}
                  content={effectiveActivityContent}
                  activityJsFile={selectedActivity?.js_file}
                  onComplete={handleActivityComplete}
                  activityProps={{
                    allStudentsCompleted,
                    activityId: Number(selectedActivityId),
                    isFocusedMode,
                    onResetStudentRound: handleResetStudentRound,
                    onContentChange: handleActivityContentChange,
                  }}
                />
              </div>
            ) : (
              <div className="rounded-xl bg-white p-4 text-gray-500 shadow-sm">
                {isFocusedMode
                  ? "Chargement de l'élève ciblé..."
                  : "Sélectionnez un élève pour commencer l'activité."}
              </div>
            )}
          </div>

          {!isDemoMode && !isFocusedMode && (
            <div id="student-view-leaderboard-panel" className="w-full min-w-0 self-stretch">
              <LeaderboardPanel
                leaderboard={leaderboard}
                selectedClassId={selectedClassId}
                selectedActivityId={selectedActivityId}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StudentView;
