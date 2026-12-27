import React, { useCallback, useEffect, useState } from "react";
import ConfirmModal from "../components/ConfirmModal";
import StudentsImportExportPanel from "../components/StudentsImportExportPanel";
import GlobalImportExportPanel from "../components/GlobalImportExportPanel";
import ActivitiesManagementPanel from "../components/ActivitiesManagementPanel";
import TeachersManagementPanel from "../components/TeachersManagementPanel";
import ClassesManagementPanel from "../components/ClassesManagementPanel";
import SystemUpdatePanel from "../components/SystemUpdatePanel";
import WordsManagementPanel from "../components/WordsManagementPanel";
import SentencesManagementPanel from "../components/SentencesManagementPanel";
import CharactersManagementPanel from "../components/CharactersManagementPanel";
import VocabularyCreatorPanel from "../components/VocabularyCreatorPanel";
import CollapsibleSection from "../components/CollapsibleSection";
import useConfirm from "../hooks/useConfirm";
import {
  loadActivitiesIntoState,
  loadClassesIntoState,
  loadTeachersIntoState,
} from "../utils/dataLoaders";

const VIEW_BACKGROUND_ICON = `${import.meta.env.BASE_URL}images/favicon_io/favicon.png`;

const AdminView = () => {
  const [openSectionId, setOpenSectionId] = useState("");
  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loadingTeachers, setLoadingTeachers] = useState(false);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [pendingActivityTemplate, setPendingActivityTemplate] = useState(null);

  const { confirmAction, confirmModalState } = useConfirm();

  const refreshAdminData = useCallback(async () => {
    await Promise.all([
      loadClassesIntoState(setClasses, setLoadingClasses),
      loadTeachersIntoState(setTeachers, setLoadingTeachers),
    ]);
  }, []);

  const refreshActivities = useCallback(async () => {
    await loadActivitiesIntoState(setActivities, setLoadingActivities);
  }, []);

  const handleActivityTemplateConsumed = useCallback(() => {
    setPendingActivityTemplate(null);
  }, []);

  useEffect(() => {
    refreshAdminData();
    refreshActivities();
  }, [refreshAdminData, refreshActivities]);

  const handleUseAiSentenceAsActivityTemplate = (template) => {
    if (!template?.content) {
      return;
    }

    setPendingActivityTemplate(template);
    setOpenSectionId("activities-management");
  };

  const handleToggleSection = (sectionId) => {
    setOpenSectionId((currentSectionId) =>
      currentSectionId === sectionId ? "" : sectionId
    );
  };

  return (
    <div
      id="admin-view-root"
      style={{ "--view-background-icon": `url(${VIEW_BACKGROUND_ICON})` }}
      className="min-h-screen bg-[#e2ebf6] px-4 py-6"
    >
      <div className="w-full max-w-[1320px] mx-auto">
        <h2 id="admin-view-title" className="text-2xl font-bold text-slate-800 mb-4 sm:mb-5">
          Tableau de bord Administrateur
        </h2>

        <CollapsibleSection
          id="admin-teachers-management"
          title="Enseignants"
          isOpen={openSectionId === "teachers-management"}
          onToggle={() => handleToggleSection("teachers-management")}
        >
          <TeachersManagementPanel
            teachers={teachers}
            classes={classes}
            loadingTeachers={loadingTeachers}
            onDataChanged={refreshAdminData}
            confirmAction={confirmAction}
            hideTitle
          />
        </CollapsibleSection>

        <CollapsibleSection
          id="admin-classes-management"
          title="Classes"
          isOpen={openSectionId === "classes-management"}
          onToggle={() => handleToggleSection("classes-management")}
        >
          <ClassesManagementPanel
            classes={classes}
            teachers={teachers}
            loadingClasses={loadingClasses}
            onDataChanged={refreshAdminData}
            confirmAction={confirmAction}
            hideTitle
          />
        </CollapsibleSection>

        <CollapsibleSection
          id="admin-activities-management"
          title="Activités"
          isOpen={openSectionId === "activities-management"}
          onToggle={() => handleToggleSection("activities-management")}
        >
          <ActivitiesManagementPanel
            activities={activities}
            loadingActivities={loadingActivities}
            onRefreshActivities={refreshActivities}
            confirmAction={confirmAction}
            allowCreate
            allowDelete
            pendingTemplate={pendingActivityTemplate}
            onTemplateConsumed={handleActivityTemplateConsumed}
            hideTitle
          />
        </CollapsibleSection>

        <CollapsibleSection
          id="admin-words-management"
          title="Mots"
          isOpen={openSectionId === "words-management"}
          onToggle={() => handleToggleSection("words-management")}
        >
          <WordsManagementPanel hideTitle />
        </CollapsibleSection>

        <CollapsibleSection
          id="admin-characters-management"
          title="Personnages"
          isOpen={openSectionId === "characters-management"}
          onToggle={() => handleToggleSection("characters-management")}
        >
          <CharactersManagementPanel hideTitle />
        </CollapsibleSection>

        <CollapsibleSection
          id="admin-sentences-management"
          title="Phrases"
          isOpen={openSectionId === "sentences-management"}
          onToggle={() => handleToggleSection("sentences-management")}
        >
          <SentencesManagementPanel
            onUseAsActivityTemplate={handleUseAiSentenceAsActivityTemplate}
            hideTitle
          />
        </CollapsibleSection>

        <CollapsibleSection
          id="admin-vocabulary-management"
          title="Vocabulaire (IA & Répétition espacée)"
          isOpen={openSectionId === "vocabulary-management"}
          onToggle={() => handleToggleSection("vocabulary-management")}
        >
          <VocabularyCreatorPanel
            classes={classes}
            activities={activities}
            onActivitiesUpdated={refreshActivities}
            hideTitle
            isAdmin
          />
        </CollapsibleSection>

        <CollapsibleSection
          id="admin-system-update"
          title="Mise à jour de l'application"
          isOpen={openSectionId === "system-update"}
          onToggle={() => handleToggleSection("system-update")}
        >
          <SystemUpdatePanel hideTitle />
        </CollapsibleSection>

        <CollapsibleSection
          id="admin-global-import-export"
          title="Import / Export global"
          isOpen={openSectionId === "global-import-export"}
          onToggle={() => handleToggleSection("global-import-export")}
        >
          <GlobalImportExportPanel hideTitle />
        </CollapsibleSection>

        <CollapsibleSection
          id="admin-students-import-export"
          title="Import / Export des élèves (Admin)"
          isOpen={openSectionId === "students-import-export"}
          onToggle={() => handleToggleSection("students-import-export")}
        >
          <StudentsImportExportPanel title="Import / Export des élèves (Admin)" hideTitle />
        </CollapsibleSection>
      </div>
      <ConfirmModal
        {...confirmModalState}
        confirmStyle="danger"
        confirmText="Confirmer"
      />
    </div>
  );
};

export default AdminView;
