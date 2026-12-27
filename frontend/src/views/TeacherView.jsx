import React, { useCallback, useEffect, useState } from "react";
import ConfirmModal from "../components/ConfirmModal";
import StudentsImportExportPanel from "../components/StudentsImportExportPanel";
import ActivitiesManagementPanel from "../components/ActivitiesManagementPanel";
import StudentsManagementPanel from "../components/StudentsManagementPanel";
import GroupManagementPanel from "../components/GroupManagementPanel";
import ResultsManagementPanel from "../components/ResultsManagementPanel";
import CollapsibleSection from "../components/CollapsibleSection";
import WorkshopManagementPanel from "../components/WorkshopManagementPanel";
import VocabularyCreatorPanel from "../components/VocabularyCreatorPanel";
import useConfirm from "../hooks/useConfirm";
import {
  fetchGroupsByClass,
  fetchStudents,
  loadActivitiesIntoState,
  loadClassesIntoState,
} from "../utils/dataLoaders";

const VIEW_BACKGROUND_ICON = `${import.meta.env.BASE_URL}images/favicon_io/favicon.png`;

const TeacherView = () => {
  const [openSectionId, setOpenSectionId] = useState("");
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [students, setStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [groups, setGroups] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [activities, setActivities] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(false);

  const { confirmAction, confirmModalState } = useConfirm();

  const refreshActivities = useCallback(async () => {
    await loadActivitiesIntoState(setActivities, setLoadingActivities);
  }, []);

  const loadStudents = useCallback(async () => {
    if (!selectedClassId) {
      setStudents([]);
      return;
    }

    setLoadingStudents(true);
    try {
      const data = await fetchStudents();
      const filtered = data.filter(
        (student) => String(student.class_id) === String(selectedClassId)
      );
      setStudents(filtered);
    } catch {
      setStudents([]);
    } finally {
      setLoadingStudents(false);
    }
  }, [selectedClassId]);

  const loadGroups = useCallback(async () => {
    if (!selectedClassId) {
      setGroups([]);
      return;
    }

    setLoadingGroups(true);
    try {
      const data = await fetchGroupsByClass(selectedClassId);
      setGroups(data);
    } catch {
      setGroups([]);
    } finally {
      setLoadingGroups(false);
    }
  }, [selectedClassId]);

  const refreshRoster = useCallback(async () => {
    await Promise.all([loadStudents(), loadGroups()]);
  }, [loadStudents, loadGroups]);

  const handleGroupColorUpdated = useCallback((groupId, color) => {
    setGroups((prevGroups) =>
      prevGroups.map((g) => (String(g.id) === String(groupId) ? { ...g, color } : g))
    );
  }, []);

  useEffect(() => {
    loadClassesIntoState(setClasses);
    refreshActivities();
  }, [refreshActivities]);

  useEffect(() => {
    loadStudents();
    loadGroups();
  }, [loadStudents, loadGroups]);

  const selectedClass =
    classes.find((cls) => String(cls.id) === String(selectedClassId)) || null;

  const handleToggleSection = (sectionId) => {
    setOpenSectionId((currentSectionId) =>
      currentSectionId === sectionId ? "" : sectionId
    );
  };

  const handleOpenResultsView = () => {
    const resultsUrl = new URL("/results", window.location.origin);
    if (selectedClassId) {
      resultsUrl.searchParams.set("selectedClassId", selectedClassId);
    }
    window.open(resultsUrl.toString(), "_blank", "noopener,noreferrer");
  };

  const handleOpenActivitiesView = () => {
    const activitiesUrl = new URL("/", window.location.origin);
    if (selectedClassId) {
      activitiesUrl.searchParams.set("selectedClassId", selectedClassId);
    }
    window.open(activitiesUrl.toString(), "_blank", "noopener,noreferrer");
  };

  return (
    <div
      id="teacher-view-root"
      style={{ "--view-background-icon": `url(${VIEW_BACKGROUND_ICON})` }}
      className="min-h-screen bg-[#e2ebf6] px-3 py-4 sm:px-4 sm:py-6"
    >
      <div className="w-full max-w-[1320px] mx-auto">
        <div
          id="teacher-view-header"
          className="mb-4 flex flex-col items-stretch justify-between gap-3 sm:mb-5 lg:flex-row lg:items-center lg:gap-4"
        >
          <h2
            id="teacher-view-title"
            className="shrink-0 text-xl font-bold text-slate-800 sm:text-2xl"
          >
            Espace Enseignant
          </h2>

          <div
            id="bloc-classe-active"
            className="flex w-full items-center gap-2.5 rounded-xl bg-white px-3.5 py-2 shadow-sm lg:flex-1 lg:max-w-md"
          >
            <label
              id="bloc-classe-active-label"
              htmlFor="teacher-view-class-selector"
              className="shrink-0 text-sm font-semibold text-slate-700"
            >
              Classe ciblée
            </label>
            <select
              id="teacher-view-class-selector"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:outline-hidden focus:ring-2 focus:ring-sky-400"
            >
              <option value="">Sélectionner une classe</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div
            id="teacher-view-navigation-actions"
            className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end sm:gap-3"
          >
            <button
              id="teacher-view-activities-button"
              type="button"
              onClick={handleOpenActivitiesView}
              className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 sm:flex-none sm:px-4"
            >
              Ouvrir les activités
            </button>
            <button
              id="teacher-view-results-button"
              type="button"
              onClick={handleOpenResultsView}
              className="flex-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 sm:flex-none sm:px-4"
            >
              Tableau des résultats
            </button>
          </div>
        </div>

        {selectedClassId && (
          <CollapsibleSection
            id="teacher-students-management"
            title="Elèves"
            isOpen={openSectionId === "students-management"}
            onToggle={() => handleToggleSection("students-management")}
          >
            <StudentsManagementPanel
              key={selectedClassId}
              selectedClassId={selectedClassId}
              students={students}
              loadingStudents={loadingStudents}
              onRefreshStudents={loadStudents}
              onRosterChanged={refreshRoster}
              confirmAction={confirmAction}
              hideTitle
            />
          </CollapsibleSection>
        )}

        {selectedClassId && (
          <CollapsibleSection
            id="teacher-groups-management"
            title="Groupes"
            isOpen={openSectionId === "groups-management"}
            onToggle={() => handleToggleSection("groups-management")}
          >
            <GroupManagementPanel
              key={selectedClassId}
              selectedClassId={selectedClassId}
              groups={groups}
              students={students}
              loadingGroups={loadingGroups}
              onRefreshGroups={loadGroups}
              onRosterChanged={refreshRoster}
              onGroupColorUpdated={handleGroupColorUpdated}
              confirmAction={confirmAction}
              hideTitle
            />
          </CollapsibleSection>
        )}

        {selectedClassId && (
          <CollapsibleSection
            id="teacher-workshop-management"
            title="Atelier"
            isOpen={openSectionId === "workshop-management"}
            onToggle={() => handleToggleSection("workshop-management")}
          >
            <div id="teacher-workshop-panel-wrapper" className="w-full">
              <WorkshopManagementPanel
                key={selectedClassId}
                selectedClass={selectedClass}
                students={students}
                groups={groups}
                activities={activities}
                confirmAction={confirmAction}
              />
            </div>
          </CollapsibleSection>
        )}

        {selectedClassId && (
          <CollapsibleSection
            id="teacher-results-management"
            title="Résultats"
            isOpen={openSectionId === "results-management"}
            onToggle={() => handleToggleSection("results-management")}
          >
            <ResultsManagementPanel
              key={selectedClassId}
              selectedClassId={selectedClassId}
              students={students}
              groups={groups}
              activities={activities}
              confirmAction={confirmAction}
              hideTitle
            />
          </CollapsibleSection>
        )}

        <CollapsibleSection
          id="teacher-vocabulary-management"
          title="Vocabulaire (Séquences, Évaluation & Suivi)"
          isOpen={openSectionId === "vocabulary-management"}
          onToggle={() => handleToggleSection("vocabulary-management")}
        >
          <div id="teacher-vocabulary-panel-wrapper" className="w-full">
            <VocabularyCreatorPanel
              selectedClassId={selectedClassId}
              classes={classes}
              activities={activities}
              onActivitiesUpdated={refreshActivities}
              hideTitle
            />
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          id="teacher-activities-management"
          title="Activités"
          isOpen={openSectionId === "activities-management"}
          onToggle={() => handleToggleSection("activities-management")}
        >
          <div id="zone-gestion-activites" className="w-full">
            <ActivitiesManagementPanel
              activities={activities}
              loadingActivities={loadingActivities}
              onRefreshActivities={refreshActivities}
              alwaysShowList
              hideTitle
            />
          </div>
        </CollapsibleSection>

        {selectedClassId && (
          <CollapsibleSection
            id="teacher-students-import-export"
            title="Import / Export des élèves (Enseignant)"
            isOpen={openSectionId === "students-import-export"}
            onToggle={() => handleToggleSection("students-import-export")}
          >
            <StudentsImportExportPanel
              title="Import / Export des élèves (Enseignant)"
              selectedClassId={selectedClassId}
              requireClassSelection
              hideTitle
            />
          </CollapsibleSection>
        )}
      </div>
      <ConfirmModal
        {...confirmModalState}
        confirmStyle="danger"
        confirmText="Confirmer"
      />
    </div>
  );
};

export default TeacherView;
