import React, { useEffect, useState } from "react";
import { AddIcon, DeleteAllIcon, DeleteIcon, EditIcon } from "./ActionIcons";
import { API_URL } from "../config/api";
import useAlignedSidePanel from "../hooks/useAlignedSidePanel";
import useAutoDismissMessage from "../hooks/useAutoDismissMessage";

export const buildTeacherUpdateRequest = (selectedTeacher, { name, email, password }) => {
  const trimmedName = String(name || "").trim();
  const trimmedEmail = String(email || "").trim();
  const trimmedPassword = String(password || "").trim();
  const passwordToSave = trimmedPassword || String(selectedTeacher?.password || "");

  if (!trimmedName || !trimmedEmail) {
    throw new Error("Les champs nom et email sont obligatoires");
  }

  if (!passwordToSave) {
    throw new Error("Le mot de passe est obligatoire");
  }

  const isSameName = trimmedName === String(selectedTeacher?.name || "").trim();
  const isSameEmail = trimmedEmail === String(selectedTeacher?.email || "").trim();
  const isPasswordUnchanged = !trimmedPassword;

  if (isSameName && isSameEmail && isPasswordUnchanged) {
    return { unchanged: true };
  }

  return {
    unchanged: false,
    payload: {
      name: trimmedName,
      email: trimmedEmail,
      password: passwordToSave,
    },
  };
};

const TeachersManagementPanel = ({
  teachers = [],
  classes = [],
  loadingTeachers = false,
  onDataChanged = null,
  confirmAction = null,
  initialShowList = false,
  initialSelectedTeacherId = "",
  hideTitle = false,
}) => {
  const initialSelectedTeacher = initialSelectedTeacherId
    ? teachers.find((teacher) => String(teacher.id) === String(initialSelectedTeacherId)) || null
    : null;

  const [teacherName, setTeacherName] = useState("");
  const [teacherEmail, setTeacherEmail] = useState("");
  const [teacherPassword, setTeacherPassword] = useState("");
  const [teacherSelectedClassId, setTeacherSelectedClassId] = useState("");
  const [submittingTeacher, setSubmittingTeacher] = useState(false);
  const [teacherMessage, setTeacherMessage] = useState("");
  const [teacherError, setTeacherError] = useState("");

  const [showTeachersList, setShowTeachersList] = useState(initialShowList);
  const [selectedTeacherId, setSelectedTeacherId] = useState(
    initialSelectedTeacher ? String(initialSelectedTeacher.id) : ""
  );
  const [editTeacherName, setEditTeacherName] = useState(
    initialSelectedTeacher ? String(initialSelectedTeacher.name || "") : ""
  );
  const [editTeacherEmail, setEditTeacherEmail] = useState(
    initialSelectedTeacher ? String(initialSelectedTeacher.email || "") : ""
  );
  const [editTeacherPassword, setEditTeacherPassword] = useState("");
  const [deletingTeacherId, setDeletingTeacherId] = useState("");
  const [deletingAllTeachers, setDeletingAllTeachers] = useState(false);

  const { show: showTeacherMessage, fade: fadeTeacherMessage } = useAutoDismissMessage(
    teacherMessage,
    setTeacherMessage
  );

  useEffect(() => {
    setSelectedTeacherId((prev) =>
      teachers.some((teacher) => String(teacher.id) === String(prev)) ? prev : ""
    );
  }, [teachers]);

  useEffect(() => {
    setTeacherSelectedClassId((prev) =>
      classes.some((cls) => String(cls.id) === String(prev)) ? prev : ""
    );
  }, [classes]);

  const selectedTeacher =
    teachers.find((teacher) => String(teacher.id) === String(selectedTeacherId)) || null;

  const shouldRenderEditSection = showTeachersList && Boolean(selectedTeacher);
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
    registerItemRef: registerTeacherRowRef,
    requestScrollIntoView: requestScrollEditIntoView,
    resetAlignment: resetEditAlignment,
    sidePanelStyle: editSectionStyle,
    sidePanelClassName: editSectionAlignmentClassName,
  } = useAlignedSidePanel({
    isVisible: shouldRenderEditSection,
    selectedId: selectedTeacherId,
    layoutDeps: [teachers.length, classes.length],
  });

  const handleToggleTeachersList = async () => {
    const next = !showTeachersList;
    setShowTeachersList(next);
    if (next) {
      await onDataChanged?.();
    } else {
      setSelectedTeacherId("");
      setEditTeacherName("");
      setEditTeacherEmail("");
      setEditTeacherPassword("");
      resetEditAlignment();
    }
  };

  const handleSelectTeacher = (teacher) => {
    if (!teacher?.id) {
      return;
    }

    requestScrollEditIntoView();
    setSelectedTeacherId(String(teacher.id));
    setEditTeacherName(String(teacher.name || ""));
    setEditTeacherEmail(String(teacher.email || ""));
    setEditTeacherPassword("");
    setTeacherError("");
  };

  const handleAddTeacher = async (e) => {
    e.preventDefault();
    setSubmittingTeacher(true);
    setTeacherError("");
    setTeacherMessage("");

    try {
      if (!teacherName.trim() || !teacherEmail.trim() || !teacherPassword.trim()) {
        throw new Error("Les champs nom, email et mot de passe sont obligatoires");
      }

      const createTeacherResp = await fetch(`${API_URL}/teachers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: teacherName.trim(),
          email: teacherEmail.trim(),
          password: teacherPassword,
        }),
      });

      const createTeacherData = await createTeacherResp.json();
      if (!createTeacherResp.ok) {
        throw new Error(createTeacherData.error || "Erreur lors de la création de l'enseignant");
      }

      const teacherId = createTeacherData.id;

      if (teacherSelectedClassId) {
        const selectedClass = classes.find((c) => String(c.id) === String(teacherSelectedClassId));
        if (!selectedClass) {
          throw new Error("Classe sélectionnée introuvable");
        }

        const assignResp = await fetch(`${API_URL}/classes/${teacherSelectedClassId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: selectedClass.name,
            teacher_id: teacherId,
          }),
        });

        const assignData = await assignResp.json();
        if (!assignResp.ok) {
          throw new Error(assignData.error || "Enseignant créé, mais association à la classe échouée");
        }
      }

      setTeacherMessage(
        teacherSelectedClassId ? "Enseignant créé et associé à la classe" : "Enseignant créé"
      );
      setTeacherName("");
      setTeacherEmail("");
      setTeacherPassword("");
      setTeacherSelectedClassId("");
      await onDataChanged?.();
    } catch (err) {
      setTeacherError(err.message || "Erreur inconnue");
    } finally {
      setSubmittingTeacher(false);
    }
  };

  const handleUpdateTeacher = async (e) => {
    e.preventDefault();

    if (!selectedTeacher) {
      setTeacherError("Aucun enseignant sélectionné");
      return;
    }

    setTeacherError("");
    setTeacherMessage("");

    try {
      const updateRequest = buildTeacherUpdateRequest(selectedTeacher, {
        name: editTeacherName,
        email: editTeacherEmail,
        password: editTeacherPassword,
      });

      if (updateRequest.unchanged) {
        setTeacherMessage("Aucune modification détectée");
        return;
      }

      const resp = await fetch(`${API_URL}/teachers/${selectedTeacher.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updateRequest.payload),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Erreur lors de la modification de l'enseignant");
      }

      setTeacherMessage("Enseignant modifié");
      await onDataChanged?.();
      setEditTeacherName(updateRequest.payload.name);
      setEditTeacherEmail(updateRequest.payload.email);
      setEditTeacherPassword("");
    } catch (err) {
      setTeacherError(err.message || "Erreur inconnue");
    }
  };

  const deleteTeacherById = async (teacherId) => {
    const resp = await fetch(`${API_URL}/teachers/${teacherId}`, {
      method: "DELETE",
    });

    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || "Erreur lors de la suppression de l'enseignant");
    }
  };

  const handleDeleteTeacher = async (teacher) => {
    if (!teacher?.id) {
      return;
    }

    const confirmDelete = confirmAction
      ? await confirmAction(
          "Supprimer l'enseignant",
          `Supprimer l'enseignant ${teacher.name} et le dissocier de ses classes ?`
        )
      : true;
    if (!confirmDelete) {
      return;
    }

    setDeletingTeacherId(String(teacher.id));
    setTeacherError("");
    setTeacherMessage("");

    try {
      await deleteTeacherById(teacher.id);
      setSelectedTeacherId((prev) => (String(prev) === String(teacher.id) ? "" : prev));
      await onDataChanged?.();
      setTeacherMessage("Enseignant supprimé");
    } catch (err) {
      setTeacherError(err.message || "Erreur inconnue");
    } finally {
      setDeletingTeacherId("");
    }
  };

  const handleDeleteAllTeachers = async () => {
    if (teachers.length === 0) {
      return;
    }

    const confirmDelete = confirmAction
      ? await confirmAction(
          "Tout supprimer",
          "Supprimer tous les enseignants et les dissocier de leurs classes ?"
        )
      : true;
    if (!confirmDelete) {
      return;
    }

    setDeletingAllTeachers(true);
    setTeacherError("");
    setTeacherMessage("");

    try {
      for (const teacher of teachers) {
        await deleteTeacherById(teacher.id);
      }

      setSelectedTeacherId("");
      await onDataChanged?.();
      setTeacherMessage("Tous les enseignants ont été supprimés");
    } catch (err) {
      setTeacherError(err.message || "Erreur inconnue");
    } finally {
      setDeletingAllTeachers(false);
    }
  };

  return (
    <div id="teachers-panel-root" className="w-full flex flex-col gap-6 mb-6 lg:flex-row">
      <section
        id="teachers-panel-form-section"
        className={`w-full shrink-0 bg-white rounded-xl shadow-sm p-6 ${formSectionClassName}`}
      >
        {!hideTitle && (
          <h3 id="teachers-panel-title" className="text-xl font-bold text-slate-800 mb-4">
            Gestion des enseignants
          </h3>
        )}

        <form id="teachers-panel-form" onSubmit={handleAddTeacher} className="space-y-4">
          <div id="teachers-panel-name-field">
            <label className="block text-sm font-semibold text-slate-700 mb-1">Nom</label>
            <input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
              placeholder="Ex: Mme Martin"
            />
          </div>

          <div id="teachers-panel-email-field">
            <label className="block text-sm font-semibold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={teacherEmail}
              onChange={(e) => setTeacherEmail(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
              placeholder="Ex: martin@ecole.local"
            />
          </div>

          <div id="teachers-panel-password-field">
            <label className="block text-sm font-semibold text-slate-700 mb-1">Mot de passe</label>
            <input
              type="password"
              value={teacherPassword}
              onChange={(e) => setTeacherPassword(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
              placeholder="Mot de passe"
            />
          </div>

          <div id="teachers-panel-class-field">
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Associer à une classe
            </label>
            <select
              value={teacherSelectedClassId}
              onChange={(e) => setTeacherSelectedClassId(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
            >
              <option value="">Aucune</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div id="teachers-panel-actions" className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={submittingTeacher}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-600 text-white rounded-lg hover:bg-sky-700 disabled:opacity-60"
            >
              <AddIcon />
              {submittingTeacher ? "Ajout en cours..." : "Ajouter"}
            </button>

            <button
              type="button"
              onClick={handleToggleTeachersList}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              {showTeachersList ? "Masquer la Liste des Enseignants" : "Liste des Enseignants"}
            </button>
          </div>
        </form>

        {showTeacherMessage && teacherMessage && (
          <div
            id="teachers-panel-message"
            className={`mt-4 bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-sm text-emerald-800 transition-opacity duration-500 ${
              fadeTeacherMessage ? "opacity-0" : "opacity-100"
            }`}
          >
            {teacherMessage}
          </div>
        )}

        {teacherError && (
          <div
            id="teachers-panel-error"
            className="mt-4 bg-rose-50 border border-rose-200 rounded-lg p-3 text-sm text-rose-700"
          >
            {teacherError}
          </div>
        )}
      </section>

      {showTeachersList && (
        <section
          ref={listSectionRef}
          id="teachers-panel-list-section"
          className={`w-full grow bg-white rounded-xl shadow-sm p-6 ${listSectionClassName}`}
        >
          <div
            id="teachers-panel-list-header"
            className="flex items-center justify-between mb-4 gap-3"
          >
            <h3 id="teachers-panel-list-title" className="text-xl font-bold text-slate-800">
              Liste des Enseignants
            </h3>
            <button
              type="button"
              onClick={handleDeleteAllTeachers}
              title="Supprimer tous les Enseignants"
              disabled={teachers.length === 0 || deletingAllTeachers}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-rose-600 text-white rounded-sm hover:bg-rose-700 disabled:opacity-60"
            >
              <DeleteAllIcon />
              {deletingAllTeachers ? "Suppression..." : ""}
            </button>
          </div>

          {loadingTeachers ? (
            <p className="text-slate-500 text-sm">Chargement...</p>
          ) : teachers.length === 0 ? (
            <p className="text-slate-500 text-sm">Aucun enseignant trouvé.</p>
          ) : (
            <ul id="teachers-panel-list" className="space-y-3">
              {teachers.map((teacher) => {
                const linkedClasses = classes.filter(
                  (c) => Number(c.teacher_id) === Number(teacher.id)
                );
                const classesText =
                  linkedClasses.length > 0
                    ? linkedClasses.map((c) => c.name).join(", ")
                    : "Aucune";

                return (
                  <li
                    ref={registerTeacherRowRef(teacher.id)}
                    id={`teacher-row-${teacher.id}`}
                    key={teacher.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectTeacher(teacher)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleSelectTeacher(teacher);
                      }
                    }}
                    className={`border rounded-lg p-3 cursor-pointer ${
                      String(selectedTeacherId) === String(teacher.id)
                        ? "border-indigo-400 bg-indigo-50"
                        : "border-slate-200"
                    }`}
                  >
                    <div
                      id={`teacher-row-actions-${teacher.id}`}
                      className="flex items-center justify-between gap-3"
                    >
                      <div>
                        <p id={`teacher-name-${teacher.id}`} className="font-semibold text-slate-800">
                          {teacher.name}
                        </p>
                        <p className="text-sm text-slate-600 break-all">{teacher.email}</p>
                        <p className="text-sm text-slate-600">Classes associées : {classesText}</p>
                      </div>
                      {String(selectedTeacherId) === String(teacher.id) && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleDeleteTeacher(teacher);
                          }}
                          title="Supprimer l'Enseignant"
                          disabled={
                            deletingTeacherId === String(teacher.id) || deletingAllTeachers
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-rose-600 text-white rounded-sm hover:bg-rose-700 disabled:opacity-60"
                        >
                          <DeleteIcon />
                          {deletingTeacherId === String(teacher.id) ? "Suppression..." : ""}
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
          id="teachers-panel-edit-section"
          style={editSectionStyle}
          className={`w-full grow bg-white rounded-xl shadow-sm p-6 ${editSectionAlignmentClassName} lg:basis-1/3 lg:max-w-[33.333333%]`}
        >
          <h3
            ref={editTitleRef}
            id="teachers-panel-edit-title"
            className="text-xl font-bold text-slate-800 mb-4"
          >
            Modifier l'enseignant
          </h3>

          <form id="teachers-panel-edit-form" onSubmit={handleUpdateTeacher} className="space-y-4">
            <div id="teachers-panel-edit-name-field">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Nom</label>
              <input
                type="text"
                value={editTeacherName}
                onChange={(e) => setEditTeacherName(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
                placeholder="Ex: Mme Martin"
              />
            </div>

            <div id="teachers-panel-edit-email-field">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={editTeacherEmail}
                onChange={(e) => setEditTeacherEmail(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
                placeholder="Ex: martin@ecole.local"
              />
            </div>

            <div id="teachers-panel-edit-password-field">
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Mot de passe
              </label>
              <input
                type="password"
                value={editTeacherPassword}
                onChange={(e) => setEditTeacherPassword(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
                placeholder="Laisser vide pour conserver"
              />
            </div>

            <div id="teachers-panel-edit-actions" className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={deletingAllTeachers}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-60"
              >
                <EditIcon />
                Modifier
              </button>
            </div>
          </form>

          <p className="mt-3 text-xs text-slate-500">
            Classes associées :{" "}
            {classes
              .filter((c) => Number(c.teacher_id) === Number(selectedTeacher.id))
              .map((c) => c.name)
              .join(", ") || "Aucune"}
          </p>
        </section>
      )}
    </div>
  );
};

export default TeachersManagementPanel;
