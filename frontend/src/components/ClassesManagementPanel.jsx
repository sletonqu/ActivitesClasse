import React, { useEffect, useState } from "react";
import { AddIcon, DeleteAllIcon, DeleteIcon, EditIcon } from "./ActionIcons";
import { API_URL } from "../config/api";
import useAlignedSidePanel from "../hooks/useAlignedSidePanel";
import useAutoDismissMessage from "../hooks/useAutoDismissMessage";

export const buildClassUpdateRequest = (selectedClass, { name, teacherId }) => {
  const trimmedName = String(name || "").trim();
  const nextTeacherId = teacherId === "" ? null : Number(teacherId);

  if (!trimmedName) {
    throw new Error("Le nom de la classe est obligatoire");
  }

  if (nextTeacherId !== null && Number.isNaN(nextTeacherId)) {
    throw new Error("teacher_id invalide");
  }

  const currentTeacherId =
    selectedClass?.teacher_id === null ||
    selectedClass?.teacher_id === undefined ||
    selectedClass?.teacher_id === ""
      ? null
      : Number(selectedClass.teacher_id);

  const sameTeacherId =
    (currentTeacherId === null && nextTeacherId === null) ||
    (currentTeacherId !== null &&
      nextTeacherId !== null &&
      Number(currentTeacherId) === Number(nextTeacherId));

  if (trimmedName === String(selectedClass?.name || "").trim() && sameTeacherId) {
    return { unchanged: true };
  }

  return {
    unchanged: false,
    payload: {
      name: trimmedName,
      teacher_id: nextTeacherId,
    },
  };
};

const ClassesManagementPanel = ({
  classes = [],
  teachers = [],
  loadingClasses = false,
  onDataChanged = null,
  confirmAction = null,
  initialShowList = false,
  initialSelectedClassId = "",
  hideTitle = false,
}) => {
  const initialSelectedClass = initialSelectedClassId
    ? classes.find((cls) => String(cls.id) === String(initialSelectedClassId)) || null
    : null;

  const [className, setClassName] = useState("");
  const [classTeacherId, setClassTeacherId] = useState("");
  const [submittingClass, setSubmittingClass] = useState(false);
  const [classMessage, setClassMessage] = useState("");
  const [classError, setClassError] = useState("");

  const [showClassesList, setShowClassesList] = useState(initialShowList);
  const [selectedClassId, setSelectedClassId] = useState(
    initialSelectedClass ? String(initialSelectedClass.id) : ""
  );
  const [editClassName, setEditClassName] = useState(
    initialSelectedClass ? String(initialSelectedClass.name || "") : ""
  );
  const [editClassTeacherId, setEditClassTeacherId] = useState(
    initialSelectedClass &&
      initialSelectedClass.teacher_id !== null &&
      initialSelectedClass.teacher_id !== undefined &&
      initialSelectedClass.teacher_id !== ""
      ? String(initialSelectedClass.teacher_id)
      : ""
  );
  const [deletingClassId, setDeletingClassId] = useState("");
  const [deletingAllClasses, setDeletingAllClasses] = useState(false);

  const { show: showClassMessage, fade: fadeClassMessage } = useAutoDismissMessage(
    classMessage,
    setClassMessage
  );

  useEffect(() => {
    setSelectedClassId((prev) =>
      classes.some((cls) => String(cls.id) === String(prev)) ? prev : ""
    );
  }, [classes]);

  useEffect(() => {
    setClassTeacherId((prev) =>
      teachers.some((teacher) => String(teacher.id) === String(prev)) ? prev : ""
    );
  }, [teachers]);

  const selectedClass =
    classes.find((cls) => String(cls.id) === String(selectedClassId)) || null;

  const shouldRenderEditSection = showClassesList && Boolean(selectedClass);
  const formSectionClassName = shouldRenderEditSection
    ? "lg:basis-1/3 lg:max-w-[33.333333%]"
    : "lg:basis-1/2 lg:max-w-[50%]";
  const listSectionClassName = shouldRenderEditSection
    ? "lg:basis-1/3 lg:max-w-[33.333333%]"
    : "lg:basis-1/2 lg:max-w-[50%]";

  const {
    listSectionRef,
    sidePanelRef: editSectionRef,
    sideTitleRef: editTitleRef,
    registerItemRef: registerClassRowRef,
    requestScrollIntoView: requestScrollEditIntoView,
    resetAlignment: resetEditAlignment,
    sidePanelStyle: editSectionStyle,
    sidePanelClassName: editSectionAlignmentClassName,
  } = useAlignedSidePanel({
    isVisible: shouldRenderEditSection,
    selectedId: selectedClassId,
    layoutDeps: [classes.length, teachers.length],
  });

  const handleToggleClassesList = async () => {
    const next = !showClassesList;
    setShowClassesList(next);
    if (next) {
      await onDataChanged?.();
    } else {
      setSelectedClassId("");
      setEditClassName("");
      setEditClassTeacherId("");
      resetEditAlignment();
    }
  };

  const handleSelectClass = (cls) => {
    if (!cls?.id) {
      return;
    }

    requestScrollEditIntoView();
    setSelectedClassId(String(cls.id));
    setEditClassName(String(cls.name || ""));
    setEditClassTeacherId(
      cls.teacher_id === null || cls.teacher_id === undefined || cls.teacher_id === ""
        ? ""
        : String(cls.teacher_id)
    );
    setClassError("");
  };

  const handleAddClass = async (e) => {
    e.preventDefault();
    setSubmittingClass(true);
    setClassError("");
    setClassMessage("");

    try {
      if (!className.trim()) {
        throw new Error("Le nom de la classe est obligatoire");
      }

      const payloadTeacherId = classTeacherId === "" ? null : Number(classTeacherId);
      if (payloadTeacherId !== null && Number.isNaN(payloadTeacherId)) {
        throw new Error("teacher_id invalide");
      }

      const createClassResp = await fetch(`${API_URL}/classes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: className.trim(),
          teacher_id: payloadTeacherId,
        }),
      });

      const createClassData = await createClassResp.json();
      if (!createClassResp.ok) {
        throw new Error(createClassData.error || "Erreur lors de la création de la classe");
      }

      setClassMessage("Classe créée");
      setClassName("");
      setClassTeacherId("");
      await onDataChanged?.();
    } catch (err) {
      setClassError(err.message || "Erreur inconnue");
    } finally {
      setSubmittingClass(false);
    }
  };

  const handleUpdateClass = async (e) => {
    e.preventDefault();

    if (!selectedClass) {
      setClassError("Aucune classe sélectionnée");
      return;
    }

    setClassError("");
    setClassMessage("");

    try {
      const updateRequest = buildClassUpdateRequest(selectedClass, {
        name: editClassName,
        teacherId: editClassTeacherId,
      });

      if (updateRequest.unchanged) {
        setClassMessage("Aucune modification détectée");
        return;
      }

      const resp = await fetch(`${API_URL}/classes/${selectedClass.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updateRequest.payload),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Erreur lors de la modification de la classe");
      }

      setClassMessage("Classe modifiée");
      await onDataChanged?.();
      setEditClassName(updateRequest.payload.name);
      setEditClassTeacherId(
        updateRequest.payload.teacher_id === null ? "" : String(updateRequest.payload.teacher_id)
      );
    } catch (err) {
      setClassError(err.message || "Erreur inconnue");
    }
  };

  const deleteClassById = async (classId) => {
    const classResp = await fetch(`${API_URL}/classes/${classId}`, { method: "DELETE" });
    const classData = await classResp.json();
    if (!classResp.ok) {
      throw new Error(classData.error || "Erreur lors de la suppression de la classe");
    }
  };

  const handleDeleteClass = async (cls) => {
    if (!cls?.id) {
      return;
    }

    const confirmDelete = confirmAction
      ? await confirmAction(
          "Supprimer la classe",
          `Supprimer la classe ${cls.name} ainsi que ses groupes, ses élèves et leurs résultats ?`
        )
      : true;
    if (!confirmDelete) {
      return;
    }

    setDeletingClassId(String(cls.id));
    setClassError("");
    setClassMessage("");

    try {
      await deleteClassById(cls.id);
      setSelectedClassId((prev) => (String(prev) === String(cls.id) ? "" : prev));
      await onDataChanged?.();
      setClassMessage("Classe supprimée");
    } catch (err) {
      setClassError(err.message || "Erreur inconnue");
    } finally {
      setDeletingClassId("");
    }
  };

  const handleDeleteAllClasses = async () => {
    if (classes.length === 0) {
      return;
    }

    const confirmDelete = confirmAction
      ? await confirmAction(
          "Tout supprimer",
          "Supprimer toutes les classes, tous les groupes, tous les élèves et tous leurs résultats ?"
        )
      : true;
    if (!confirmDelete) {
      return;
    }

    setDeletingAllClasses(true);
    setClassError("");
    setClassMessage("");

    try {
      for (const cls of classes) {
        await deleteClassById(cls.id);
      }

      setSelectedClassId("");
      await onDataChanged?.();
      setClassMessage("Toutes les classes ont été supprimées");
    } catch (err) {
      setClassError(err.message || "Erreur inconnue");
    } finally {
      setDeletingAllClasses(false);
    }
  };

  return (
    <div id="classes-panel-root" className="w-full flex flex-col gap-6 mb-6 lg:flex-row">
      <section
        id="classes-panel-form-section"
        className={`w-full shrink-0 bg-white rounded-xl shadow-sm p-6 ${formSectionClassName}`}
      >
        {!hideTitle && (
          <h3 id="classes-panel-title" className="text-xl font-bold text-slate-800 mb-4">
            Gestion des classes
          </h3>
        )}

        <form id="classes-panel-form" onSubmit={handleAddClass} className="space-y-4">
          <div id="classes-panel-name-field">
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Nom de la classe
            </label>
            <input
              type="text"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
              placeholder="Ex: CM1 A"
            />
          </div>

          <div id="classes-panel-teacher-field">
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Enseignant associé
            </label>
            <select
              value={classTeacherId}
              onChange={(e) => setClassTeacherId(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
            >
              <option value="">Aucun</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.name}
                </option>
              ))}
            </select>
          </div>

          <div id="classes-panel-actions" className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={submittingClass}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-600 text-white rounded-lg hover:bg-sky-700 disabled:opacity-60"
            >
              <AddIcon />
              {submittingClass ? "Ajout en cours..." : "Ajouter"}
            </button>

            <button
              type="button"
              onClick={handleToggleClassesList}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              {showClassesList ? "Masquer la Liste des classes" : "Liste des classes"}
            </button>
          </div>
        </form>

        {showClassMessage && classMessage && (
          <div
            id="classes-panel-message"
            className={`mt-4 bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-sm text-emerald-800 transition-opacity duration-500 ${
              fadeClassMessage ? "opacity-0" : "opacity-100"
            }`}
          >
            {classMessage}
          </div>
        )}

        {classError && (
          <div
            id="classes-panel-error"
            className="mt-4 bg-rose-50 border border-rose-200 rounded-lg p-3 text-sm text-rose-700"
          >
            {classError}
          </div>
        )}
      </section>

      {showClassesList && (
        <section
          ref={listSectionRef}
          id="classes-panel-list-section"
          className={`w-full grow bg-white rounded-xl shadow-sm p-6 ${listSectionClassName}`}
        >
          <div
            id="classes-panel-list-header"
            className="flex items-center justify-between mb-4 gap-3"
          >
            <h3 id="classes-panel-list-title" className="text-xl font-bold text-slate-800">
              Liste des classes
            </h3>
            <button
              type="button"
              onClick={handleDeleteAllClasses}
              title="Supprimer toutes les Classes"
              disabled={classes.length === 0 || deletingAllClasses}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-rose-600 text-white rounded-sm hover:bg-rose-700 disabled:opacity-60"
            >
              <DeleteAllIcon />
              {deletingAllClasses ? "Suppression..." : ""}
            </button>
          </div>

          {loadingClasses ? (
            <p className="text-slate-500 text-sm">Chargement...</p>
          ) : classes.length === 0 ? (
            <p className="text-slate-500 text-sm">Aucune classe trouvée.</p>
          ) : (
            <ul id="classes-panel-list" className="space-y-3">
              {classes.map((cls) => {
                const linkedTeacher = teachers.find(
                  (t) => Number(t.id) === Number(cls.teacher_id)
                );
                const teacherText = linkedTeacher ? linkedTeacher.name : "Aucun";

                return (
                  <li
                    ref={registerClassRowRef(cls.id)}
                    id={`class-row-${cls.id}`}
                    key={cls.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectClass(cls)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleSelectClass(cls);
                      }
                    }}
                    className={`border rounded-lg p-3 cursor-pointer ${
                      String(selectedClassId) === String(cls.id)
                        ? "border-indigo-400 bg-indigo-50"
                        : "border-slate-200"
                    }`}
                  >
                    <div
                      id={`class-row-actions-${cls.id}`}
                      className="flex items-center justify-between gap-3"
                    >
                      <div>
                        <p id={`class-name-${cls.id}`} className="font-semibold text-slate-800">
                          {cls.name}
                        </p>
                        <p className="text-sm text-slate-600">Enseignant associé: {teacherText}</p>
                      </div>
                      {String(selectedClassId) === String(cls.id) && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleDeleteClass(cls);
                          }}
                          title="Supprimer la Classe"
                          disabled={deletingClassId === String(cls.id) || deletingAllClasses}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-rose-600 text-white rounded-sm hover:bg-rose-700 disabled:opacity-60"
                        >
                          <DeleteIcon />
                          {deletingClassId === String(cls.id) ? "Suppression..." : ""}
                        </button>
                      )}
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
          id="classes-panel-edit-section"
          style={editSectionStyle}
          className={`w-full grow bg-white rounded-xl shadow-sm p-6 ${editSectionAlignmentClassName} lg:basis-1/3 lg:max-w-[33.333333%]`}
        >
          <h3
            ref={editTitleRef}
            id="classes-panel-edit-title"
            className="text-xl font-bold text-slate-800 mb-4"
          >
            Modifier la classe
          </h3>

          <form id="classes-panel-edit-form" onSubmit={handleUpdateClass} className="space-y-4">
            <div id="classes-panel-edit-name-field">
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Nom de la classe
              </label>
              <input
                type="text"
                value={editClassName}
                onChange={(e) => setEditClassName(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
                placeholder="Ex: CM1 A"
              />
            </div>

            <div id="classes-panel-edit-teacher-field">
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Enseignant associé (teacher_id)
              </label>
              <select
                value={editClassTeacherId}
                onChange={(e) => setEditClassTeacherId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
              >
                <option value="">Aucun (null)</option>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.name} (ID: {teacher.id})
                  </option>
                ))}
              </select>
            </div>

            <div id="classes-panel-edit-actions" className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={deletingAllClasses}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-60"
              >
                <EditIcon />
                Modifier
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
};

export default ClassesManagementPanel;
