import React, { useEffect, useRef, useState } from "react";
import { AddIcon, DeleteAllIcon, DeleteIcon, EditIcon } from "./ActionIcons";
import ActivityFormFields from "./ActivityFormFields";
import JsonEditorModal from "./JsonEditorModal";
import { API_URL } from "../config/api";
import useAlignedSidePanel from "../hooks/useAlignedSidePanel";
import useAutoDismissMessage from "../hooks/useAutoDismissMessage";
import {
  ACTIVITY_FILES,
  getDefaultActivityContentText,
  normalizeActivityContentForEditor,
} from "../utils/activityManagement";
import {
  getActivityDiscipline,
  getDisciplineCardStyles,
  getDisciplineLabel,
  sortActivitiesByDiscipline,
} from "../utils/activityDiscipline";

export const createEmptyActivityForm = () => ({
  title: "",
  description: "",
  discipline: "",
  category: "",
  status: "Active",
  jsFile: ACTIVITY_FILES[0],
  contentText: getDefaultActivityContentText(ACTIVITY_FILES[0]),
});

export const createEditFormFromActivity = (activity) => ({
  title: activity?.title || "",
  description: activity?.description || "",
  discipline: activity?.discipline || "",
  category: activity?.category || "",
  status: activity?.status || "Active",
  jsFile: activity?.js_file || ACTIVITY_FILES[0],
  contentText: normalizeActivityContentForEditor(activity?.content),
});

export const buildTemplateActivityForm = (template) => ({
  title: template.title || "Classification des mots d'une phrase",
  description:
    template.description || "Classe les mots demandés dans plusieurs phrases issues de la base.",
  discipline: "Français",
  category: "Grammaire",
  status: template.status || "Active",
  jsFile: template.jsFile || "src/activities/SentenceWordClassificationActivity.js",
  contentText: JSON.stringify(template.content, null, 2),
});

export const buildActivityPayload = (form) => {
  if (!form.title.trim()) {
    throw new Error("Le titre de l'activité est obligatoire");
  }

  let parsedContent = {};
  if (form.contentText.trim()) {
    parsedContent = JSON.parse(form.contentText);
  }

  return {
    title: form.title.trim(),
    description: form.description.trim(),
    content: parsedContent,
    status: form.status,
    js_file: form.jsFile || null,
    discipline: form.discipline.trim() || null,
    category: form.category.trim() || null,
  };
};

const ActivitiesManagementPanel = ({
  activities = [],
  loadingActivities = false,
  onRefreshActivities = null,
  confirmAction = null,
  allowCreate = false,
  allowDelete = false,
  alwaysShowList = false,
  pendingTemplate = null,
  onTemplateConsumed = null,
  initialShowList = false,
  initialSelectedActivityId = "",
  hideTitle = false,
}) => {
  const rootRef = useRef(null);

  const initialSelectedActivity = initialSelectedActivityId
    ? activities.find((item) => String(item.id) === String(initialSelectedActivityId)) || null
    : null;

  const [showActivitiesListState, setShowActivitiesListState] = useState(
    alwaysShowList || initialShowList
  );
  const [addForm, setAddForm] = useState(() => createEmptyActivityForm());
  const [submittingActivity, setSubmittingActivity] = useState(false);
  const [activityMessage, setActivityMessage] = useState("");
  const [activityError, setActivityError] = useState("");

  const [selectedActivityEditId, setSelectedActivityEditId] = useState(
    initialSelectedActivity ? String(initialSelectedActivity.id) : ""
  );
  const [editForm, setEditForm] = useState(() =>
    initialSelectedActivity
      ? createEditFormFromActivity(initialSelectedActivity)
      : createEmptyActivityForm()
  );
  const [submittingEditActivity, setSubmittingEditActivity] = useState(false);
  const [editActivityError, setEditActivityError] = useState("");
  const [deletingAllActivities, setDeletingAllActivities] = useState(false);
  const [deletingActivityId, setDeletingActivityId] = useState("");

  const [jsonEditorState, setJsonEditorState] = useState({
    isOpen: false,
    value: "{}",
    onSave: null,
  });

  const { show: showActivityMessage, fade: fadeActivityMessage } = useAutoDismissMessage(
    activityMessage,
    setActivityMessage
  );

  const showActivitiesList = alwaysShowList || showActivitiesListState;
  const shouldRenderFormSection = allowCreate || !hideTitle || !alwaysShowList;
  const shouldRenderEditSection = showActivitiesList && Boolean(selectedActivityEditId);

  const formSectionClassName = shouldRenderEditSection
    ? "lg:basis-1/3 lg:max-w-[33.333333%]"
    : "lg:basis-1/2 lg:max-w-[50%]";
  const listSectionClassName = shouldRenderFormSection
    ? shouldRenderEditSection
      ? "lg:basis-1/3 lg:max-w-[33.333333%]"
      : "lg:basis-1/2 lg:max-w-[50%]"
    : shouldRenderEditSection
      ? "lg:basis-1/2 lg:max-w-none"
      : "lg:basis-full lg:max-w-none";
  const editSectionClassName = shouldRenderFormSection
    ? "lg:basis-1/3 lg:max-w-[33.333333%]"
    : "lg:basis-1/2 lg:max-w-none";

  const {
    listSectionRef,
    sidePanelRef: editSectionRef,
    sideTitleRef: editTitleRef,
    registerItemRef: registerActivityCardRef,
    requestScrollIntoView: requestScrollEditIntoView,
    resetAlignment: resetEditAlignment,
    sidePanelStyle: editSectionStyle,
    sidePanelClassName: editSectionAlignmentClassName,
  } = useAlignedSidePanel({
    isVisible: shouldRenderEditSection,
    selectedId: selectedActivityEditId,
    layoutDeps: [activities.length, editActivityError, activityMessage, activityError],
  });

  const resetActivityEditor = () => {
    setSelectedActivityEditId("");
    setEditForm(createEmptyActivityForm());
    setEditActivityError("");
    resetEditAlignment();
  };

  useEffect(() => {
    if (!pendingTemplate?.content || !allowCreate) {
      return;
    }

    setAddForm(buildTemplateActivityForm(pendingTemplate));
    setActivityError("");
    setActivityMessage(
      "La nouvelle activité de classification des mots d'une phrase a été préparée dans le formulaire ci-dessus."
    );
    rootRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
    onTemplateConsumed?.();
  }, [pendingTemplate, allowCreate, onTemplateConsumed]);

  const openJsonEditor = (value, onSave) => {
    setJsonEditorState({
      isOpen: true,
      value: value || "{}",
      onSave,
    });
  };

  const handleAddFieldChange = (field, value) => {
    setAddForm((prev) => {
      if (field === "jsFile") {
        return {
          ...prev,
          jsFile: value,
          contentText: getDefaultActivityContentText(value),
        };
      }
      return { ...prev, [field]: value };
    });
  };

  const handleEditFieldChange = (field, value) => {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleToggleActivitiesList = async () => {
    const next = !showActivitiesListState;
    setShowActivitiesListState(next);
    if (next) {
      await onRefreshActivities?.();
    } else {
      resetActivityEditor();
    }
  };

  const handleAddActivity = async (e) => {
    e.preventDefault();
    setSubmittingActivity(true);
    setActivityError("");
    setActivityMessage("");

    try {
      const payload = buildActivityPayload(addForm);
      const resp = await fetch(`${API_URL}/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Erreur lors de la création de l'activité");
      }

      setActivityMessage("Activité créée");
      setAddForm(createEmptyActivityForm());
      await onRefreshActivities?.();
    } catch (err) {
      setActivityError(err.message || "Erreur inconnue");
    } finally {
      setSubmittingActivity(false);
    }
  };

  const handleSelectActivityToEdit = (activity) => {
    requestScrollEditIntoView();
    setSelectedActivityEditId(String(activity.id));
    setEditForm(createEditFormFromActivity(activity));
    setEditActivityError("");
    setActivityMessage("");
    setActivityError("");
  };

  const handleUpdateActivity = async (e) => {
    e.preventDefault();
    setSubmittingEditActivity(true);
    setEditActivityError("");
    setActivityMessage("");
    setActivityError("");

    try {
      if (!selectedActivityEditId) {
        throw new Error("Aucune activité sélectionnée");
      }

      const payload = buildActivityPayload(editForm);
      const resp = await fetch(`${API_URL}/activities/${selectedActivityEditId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Erreur lors de la modification de l'activité");
      }

      setActivityMessage("Activité modifiée");
      resetActivityEditor();
      await onRefreshActivities?.();
    } catch (err) {
      setEditActivityError(err.message || "Erreur inconnue");
    } finally {
      setSubmittingEditActivity(false);
    }
  };

  const handleDeleteActivity = async (activity) => {
    if (!activity?.id) {
      return;
    }

    const confirmed = confirmAction
      ? await confirmAction(
          "Supprimer l'activité",
          `Supprimer l'activité "${activity.title || "Sans titre"}" et ses résultats associés ?`
        )
      : true;
    if (!confirmed) {
      return;
    }

    setDeletingActivityId(String(activity.id));
    setActivityError("");
    setEditActivityError("");
    setActivityMessage("");

    try {
      const resp = await fetch(`${API_URL}/activities/${activity.id}`, {
        method: "DELETE",
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Erreur lors de la suppression de l'activité");
      }

      if (String(selectedActivityEditId) === String(activity.id)) {
        resetActivityEditor();
      }

      setActivityMessage("Activité supprimée");
      await onRefreshActivities?.();
    } catch (err) {
      setActivityError(err.message || "Erreur inconnue");
    } finally {
      setDeletingActivityId("");
    }
  };

  const handleDeleteAllActivities = async () => {
    if (activities.length === 0) {
      return;
    }

    const confirmed = confirmAction
      ? await confirmAction(
          "Tout supprimer",
          "Supprimer toutes les activités et tous les résultats associés ?"
        )
      : true;
    if (!confirmed) {
      return;
    }

    setDeletingAllActivities(true);
    setDeletingActivityId("");
    setActivityError("");
    setEditActivityError("");
    setActivityMessage("");

    try {
      const resp = await fetch(`${API_URL}/activities`, {
        method: "DELETE",
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Erreur lors de la suppression des activités");
      }

      resetActivityEditor();
      setActivityMessage("Toutes les activités ont été supprimées");
      await onRefreshActivities?.();
    } catch (err) {
      setActivityError(err.message || "Erreur inconnue");
    } finally {
      setDeletingAllActivities(false);
    }
  };

  const feedbackBlock = (
    <>
      {showActivityMessage && activityMessage && (
        <div
          id="activities-panel-message"
          className={`mt-4 bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-sm text-emerald-800 transition-opacity duration-500 ${
            fadeActivityMessage ? "opacity-0" : "opacity-100"
          }`}
        >
          {activityMessage}
        </div>
      )}

      {activityError && (
        <div
          id="activities-panel-error"
          className="mt-4 bg-rose-50 border border-rose-200 rounded-lg p-3 text-sm text-rose-700"
        >
          {activityError}
        </div>
      )}
    </>
  );

  return (
    <div
      ref={rootRef}
      id="activities-panel-root"
      className="w-full flex flex-col gap-6 mb-6 lg:flex-row"
    >
      <JsonEditorModal
        isOpen={jsonEditorState.isOpen}
        initialValue={jsonEditorState.value}
        title="Éditer le contenu JSON"
        onClose={() => setJsonEditorState((prev) => ({ ...prev, isOpen: false }))}
        onSave={(nextValue) => {
          jsonEditorState.onSave?.(nextValue);
          setJsonEditorState((prev) => ({ ...prev, isOpen: false }));
        }}
      />

      <datalist id="disciplines-list">
        <option value="Mathématiques" />
        <option value="Français" />
        <option value="Questionner le monde" />
        <option value="Outils" />
      </datalist>

      <datalist id="categories-list">
        <option value="Calcul" />
        <option value="Numération" />
        <option value="Grandeurs et Mesures" />
        <option value="Grammaire" />
        <option value="Lecture" />
        <option value="TNI" />
      </datalist>

      {shouldRenderFormSection && (
        <section
          id="activities-panel-form-section"
          className={`w-full shrink-0 bg-white rounded-xl shadow-sm p-6 ${formSectionClassName}`}
        >
          {!hideTitle && (
            <h3 id="activities-panel-title" className="text-xl font-bold text-slate-800 mb-4">
              Gestion des activités
            </h3>
          )}

          <div id="activities-panel-actions" className="flex flex-wrap gap-3">
            {allowCreate && (
              <button
                type="submit"
                disabled={submittingActivity}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-600 text-white rounded-lg hover:bg-sky-700 disabled:opacity-60"
                form="activities-panel-add-form"
              >
                <AddIcon />
                {submittingActivity ? "Ajout en cours..." : "Ajouter"}
              </button>
            )}
            {!alwaysShowList && (
              <button
                type="button"
                onClick={handleToggleActivitiesList}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
              >
                {showActivitiesList
                  ? "Masquer la Liste des activités"
                  : allowCreate
                    ? "Liste des activités"
                    : "Afficher les activités"}
              </button>
            )}
          </div>

          {allowCreate && (
            <form id="activities-panel-add-form" onSubmit={handleAddActivity} className="space-y-4">
              <ActivityFormFields
                idPrefix="activities-panel"
                values={addForm}
                onFieldChange={handleAddFieldChange}
                onOpenJsonEditor={() =>
                  openJsonEditor(addForm.contentText, (nextValue) =>
                    handleAddFieldChange("contentText", nextValue)
                  )
                }
                showPlaceholders
              />
            </form>
          )}

          {feedbackBlock}
        </section>
      )}

      {showActivitiesList && (
        <section
          ref={listSectionRef}
          id="activities-panel-list-section"
          className={`w-full grow bg-white rounded-xl shadow-sm p-6 ${listSectionClassName}`}
        >
          <div
            id="activities-panel-list-header"
            className="flex items-center justify-between mb-4 gap-3"
          >
            <h3 id="activities-panel-list-title" className="text-xl font-bold text-slate-800">
              Liste des activités
            </h3>
            {allowDelete && (
              <button
                id="activities-panel-delete-all-button"
                type="button"
                onClick={handleDeleteAllActivities}
                title="Supprimer toutes les activités"
                disabled={loadingActivities || activities.length === 0 || deletingAllActivities}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-rose-600 text-white rounded-sm hover:bg-rose-700 disabled:opacity-60"
              >
                <DeleteAllIcon />
                {deletingAllActivities ? "Suppression..." : ""}
              </button>
            )}
          </div>

          {!shouldRenderFormSection && (showActivityMessage || activityError) && (
            <div className="mb-4">{feedbackBlock}</div>
          )}

          {loadingActivities ? (
            <p className="text-slate-500 text-sm">Chargement...</p>
          ) : activities.length === 0 ? (
            <p className="text-slate-500 text-sm">Aucune activité trouvée.</p>
          ) : (
            <ul id="activities-panel-list" className="space-y-3">
              {sortActivitiesByDiscipline(activities).map((activity) => {
                  const discipline = getActivityDiscipline(activity);
                  const disciplineLabel = getDisciplineLabel(discipline);
                  const disciplineCardStyles = getDisciplineCardStyles(discipline);
                  const isSelected = String(selectedActivityEditId) === String(activity.id);

                  return (
                    <li
                      ref={registerActivityCardRef(activity.id)}
                      id={`activity-card-${activity.id}`}
                      key={activity.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectActivityToEdit(activity)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          handleSelectActivityToEdit(activity);
                        }
                      }}
                      className={`border rounded-lg p-3 cursor-pointer transition-colors ${
                        isSelected ? disciplineCardStyles.cardSelected : disciplineCardStyles.cardBg
                      }`}
                    >
                      <div
                        id={`activity-card-actions-${activity.id}`}
                        className="flex items-center justify-between gap-3"
                      >
                        <p className="font-semibold text-slate-800">
                          {activity.title}
                          {disciplineLabel && (
                            <span
                              id={`activity-card-discipline-${activity.id}`}
                              className={`ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${disciplineCardStyles.badge}`}
                            >
                              {disciplineLabel}
                              {activity.category ? ` - ${activity.category}` : ""}
                            </span>
                          )}
                        </p>
                        {isSelected && allowDelete && (
                          <button
                            id={`activity-delete-button-${activity.id}`}
                            type="button"
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              handleDeleteActivity(activity);
                            }}
                            title="Supprimer l'activité"
                            disabled={
                              deletingActivityId === String(activity.id) || deletingAllActivities
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-rose-600 text-white rounded-sm hover:bg-rose-700 disabled:opacity-60"
                          >
                            <DeleteIcon />
                            {deletingActivityId === String(activity.id) ? "Suppression..." : ""}
                          </button>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
                            activity.status === "Inactive"
                              ? "bg-white/80 text-rose-700 ring-rose-600/25"
                              : "bg-white/80 text-emerald-700 ring-emerald-600/25"
                          }`}
                        >
                          {activity.status === "Inactive" ? "● Inactive" : "● Active"}
                        </span>
                        <span className="text-xs text-slate-500">
                          {activity.js_file || "Aucun fichier"}
                        </span>
                      </div>
                    </li>
                  );
                })}
            </ul>
          )}
        </section>
      )}

      {shouldRenderEditSection && (
        <section
          ref={editSectionRef}
          id="activities-panel-edit-section"
          style={editSectionStyle}
          className={`w-full grow bg-white rounded-xl shadow-sm p-6 ${editSectionAlignmentClassName} ${editSectionClassName}`}
        >
          <h3
            ref={editTitleRef}
            id="activities-panel-edit-title"
            className="text-xl font-bold text-slate-800 mb-4"
          >
            Modifier l'activité
          </h3>

          <form
            id="activities-panel-edit-form"
            onSubmit={handleUpdateActivity}
            className="space-y-4"
          >
            <ActivityFormFields
              idPrefix="activities-panel-edit"
              values={editForm}
              onFieldChange={handleEditFieldChange}
              onOpenJsonEditor={() =>
                openJsonEditor(editForm.contentText, (nextValue) =>
                  handleEditFieldChange("contentText", nextValue)
                )
              }
            />

            <div id="activities-panel-edit-actions" className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={submittingEditActivity}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-60"
              >
                <EditIcon />
                {submittingEditActivity ? "Modification..." : "Modifier"}
              </button>
            </div>
          </form>

          {editActivityError && (
            <div
              id="activities-panel-edit-error"
              className="mt-4 bg-rose-50 border border-rose-200 rounded-lg p-3 text-sm text-rose-700"
            >
              {editActivityError}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default ActivitiesManagementPanel;
