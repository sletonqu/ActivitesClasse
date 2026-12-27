import React, { useEffect, useState } from "react";
import { AddIcon, DeleteAllIcon, DeleteIcon, EditIcon } from "./ActionIcons";
import { API_URL } from "../config/api";
import useAlignedSidePanel from "../hooks/useAlignedSidePanel";
import useAutoDismissMessage from "../hooks/useAutoDismissMessage";

export const buildStudentUpdateRequest = (selectedStudent, { name, firstname }) => {
  const currentFirstname = String(selectedStudent?.firstname || "").trim();
  const currentName = String(selectedStudent?.name || "").trim();
  const trimmedFirstname = String(firstname || "").trim();
  const trimmedName = String(name || "").trim();

  if (!trimmedFirstname || !trimmedName) {
    throw new Error("Les champs nom et prénom sont obligatoires");
  }

  if (trimmedFirstname === currentFirstname && trimmedName === currentName) {
    return { unchanged: true };
  }

  return {
    unchanged: false,
    payload: {
      name: trimmedName,
      firstname: trimmedFirstname,
      class_id: Number(selectedStudent.class_id),
      group_id:
        selectedStudent.group_id === null ||
        selectedStudent.group_id === undefined ||
        selectedStudent.group_id === ""
          ? null
          : Number(selectedStudent.group_id),
    },
  };
};

const StudentsManagementPanel = ({
  selectedClassId = "",
  students = [],
  loadingStudents = false,
  onRefreshStudents = null,
  onRosterChanged = null,
  confirmAction = null,
  initialShowList = false,
  initialSelectedStudentId = "",
  hideTitle = false,
}) => {
  const initialSelectedStudent = initialSelectedStudentId
    ? students.find((student) => String(student.id) === String(initialSelectedStudentId)) || null
    : null;

  const [studentName, setStudentName] = useState("");
  const [studentFirstname, setStudentFirstname] = useState("");
  const [submittingStudent, setSubmittingStudent] = useState(false);
  const [studentMessage, setStudentMessage] = useState("");
  const [studentError, setStudentError] = useState("");

  const [showStudentsList, setShowStudentsList] = useState(initialShowList);
  const [selectedStudentId, setSelectedStudentId] = useState(
    initialSelectedStudent ? String(initialSelectedStudent.id) : ""
  );
  const [editStudentName, setEditStudentName] = useState(
    initialSelectedStudent ? String(initialSelectedStudent.name || "") : ""
  );
  const [editStudentFirstname, setEditStudentFirstname] = useState(
    initialSelectedStudent ? String(initialSelectedStudent.firstname || "") : ""
  );
  const [deletingStudentId, setDeletingStudentId] = useState("");
  const [deletingAllStudents, setDeletingAllStudents] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState("");

  const { show: showStudentMessage, fade: fadeStudentMessage } = useAutoDismissMessage(
    studentMessage,
    setStudentMessage
  );

  useEffect(() => {
    const selected = students.find(
      (student) => String(student.id) === String(selectedStudentId)
    );

    if (!selected) {
      setSelectedStudentId("");
      setEditStudentName("");
      setEditStudentFirstname("");
      return;
    }

    setEditStudentName(String(selected.name || ""));
    setEditStudentFirstname(String(selected.firstname || ""));
  }, [students, selectedStudentId]);

  const selectedStudent =
    students.find((student) => String(student.id) === String(selectedStudentId)) || null;

  const shouldRenderEditSection = showStudentsList && Boolean(selectedStudent);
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
    registerItemRef: registerStudentRowRef,
    requestScrollIntoView: requestScrollEditIntoView,
    resetAlignment: resetEditAlignment,
    sidePanelStyle: editSectionStyle,
    sidePanelClassName: editSectionAlignmentClassName,
  } = useAlignedSidePanel({
    isVisible: shouldRenderEditSection,
    selectedId: selectedStudentId,
    layoutDeps: [students.length],
  });

  const handleToggleStudentsList = async () => {
    const next = !showStudentsList;
    setShowStudentsList(next);
    if (next) {
      await onRefreshStudents?.();
    } else {
      setSelectedStudentId("");
      setEditStudentName("");
      setEditStudentFirstname("");
      resetEditAlignment();
    }
  };

  const handleSelectStudent = (student) => {
    if (!student?.id) return;

    requestScrollEditIntoView();
    setSelectedStudentId(String(student.id));
    setEditStudentName(String(student.name || ""));
    setEditStudentFirstname(String(student.firstname || ""));
    setStudentError("");
  };

  const handleAddStudent = async (e) => {
    e.preventDefault();
    setSubmittingStudent(true);
    setStudentError("");
    setStudentMessage("");

    try {
      if (!selectedClassId) {
        throw new Error("Sélectionnez une classe avant d'ajouter un élève");
      }

      if (!studentName.trim() || !studentFirstname.trim()) {
        throw new Error("Les champs nom et prénom sont obligatoires");
      }

      const resp = await fetch(`${API_URL}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: studentName.trim(),
          firstname: studentFirstname.trim(),
          class_id: Number(selectedClassId),
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Erreur lors de l'ajout de l'élève");
      }

      setStudentMessage("Élève ajouté");
      setStudentName("");
      setStudentFirstname("");
      await onRefreshStudents?.();
    } catch (err) {
      setStudentError(err.message || "Erreur inconnue");
    } finally {
      setSubmittingStudent(false);
    }
  };

  const handleEditStudent = async (e) => {
    e.preventDefault();

    if (!selectedStudent) {
      setStudentError("Aucun élève sélectionné");
      return;
    }

    setStudentError("");
    setStudentMessage("");

    try {
      const updateRequest = buildStudentUpdateRequest(selectedStudent, {
        name: editStudentName,
        firstname: editStudentFirstname,
      });

      if (updateRequest.unchanged) {
        setStudentMessage("Aucune modification détectée");
        return;
      }

      setEditingStudentId(String(selectedStudent.id));

      const res = await fetch(`${API_URL}/students/${selectedStudent.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updateRequest.payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erreur lors de la modification de l'élève");
      }

      await onRefreshStudents?.();
      setEditStudentFirstname(updateRequest.payload.firstname);
      setEditStudentName(updateRequest.payload.name);
      setStudentMessage("Élève modifié");
    } catch (err) {
      setStudentError(err.message || "Erreur inconnue");
    } finally {
      setEditingStudentId("");
    }
  };

  const handleDeleteStudent = async (student) => {
    const confirmed = confirmAction
      ? await confirmAction(
          "Supprimer l'élève",
          `Supprimer ${student.firstname} ${student.name} et tous ses résultats associés ?`
        )
      : true;
    if (!confirmed) return;

    setDeletingStudentId(String(student.id));
    setStudentError("");
    setStudentMessage("");

    try {
      const res = await fetch(`${API_URL}/students/${student.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erreur lors de la suppression de l'élève");
      }

      if (String(selectedStudentId) === String(student.id)) {
        setSelectedStudentId("");
      }

      await (onRosterChanged ? onRosterChanged() : onRefreshStudents?.());
      setStudentMessage("Élève supprimé");
    } catch (err) {
      setStudentError(err.message || "Erreur inconnue");
    } finally {
      setDeletingStudentId("");
    }
  };

  const handleDeleteAllStudents = async () => {
    if (!selectedClassId || students.length === 0) return;

    const confirmed = confirmAction
      ? await confirmAction(
          "Supprimer tous les élèves",
          "Supprimer tous les élèves de la classe active et tous leurs résultats associés ?"
        )
      : true;
    if (!confirmed) return;

    setDeletingAllStudents(true);
    setStudentError("");
    setStudentMessage("");

    try {
      for (const student of students) {
        const studentRes = await fetch(`${API_URL}/students/${student.id}`, { method: "DELETE" });
        const studentData = await studentRes.json();
        if (!studentRes.ok) {
          throw new Error(studentData.error || "Erreur lors de la suppression de tous les élèves");
        }
      }

      setSelectedStudentId("");
      await (onRosterChanged ? onRosterChanged() : onRefreshStudents?.());
      setStudentMessage("Tous les élèves de la classe active ont été supprimés");
    } catch (err) {
      setStudentError(err.message || "Erreur inconnue");
    } finally {
      setDeletingAllStudents(false);
    }
  };

  return (
    <div id="students-panel-root" className="w-full flex flex-col gap-6 mb-6 lg:flex-row">
      <section
        id="students-panel-form-section"
        className={`w-full shrink-0 bg-white rounded-xl shadow-sm p-6 ${formSectionClassName}`}
      >
        {!hideTitle && (
          <h3 id="students-panel-title" className="text-xl font-bold text-slate-800 mb-4">
            Gestion des élèves
          </h3>
        )}

        <form id="students-panel-form" onSubmit={handleAddStudent} className="space-y-4">
          <div id="students-panel-lastname-field">
            <label className="block text-sm font-semibold text-slate-700 mb-1">Nom</label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
              placeholder="Ex: Dupont"
            />
          </div>

          <div id="students-panel-firstname-field">
            <label className="block text-sm font-semibold text-slate-700 mb-1">Prénom</label>
            <input
              type="text"
              value={studentFirstname}
              onChange={(e) => setStudentFirstname(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
              placeholder="Ex: Alice"
            />
          </div>

          <div id="students-panel-actions" className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={submittingStudent}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-600 text-white rounded-lg hover:bg-sky-700 disabled:opacity-60"
            >
              <AddIcon />
              {submittingStudent ? "Ajout en cours..." : "Ajouter"}
            </button>

            <button
              type="button"
              onClick={handleToggleStudentsList}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              {showStudentsList ? "Masquer la Liste des Élèves" : "Liste des Élèves"}
            </button>
          </div>
        </form>

        {showStudentMessage && studentMessage && (
          <div
            id="students-panel-message"
            className={`mt-4 bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-sm text-emerald-800 transition-opacity duration-500 ${
              fadeStudentMessage ? "opacity-0" : "opacity-100"
            }`}
          >
            {studentMessage}
          </div>
        )}

        {studentError && (
          <div
            id="students-panel-error"
            className="mt-4 bg-rose-50 border border-rose-200 rounded-lg p-3 text-sm text-rose-700"
          >
            {studentError}
          </div>
        )}
      </section>

      {showStudentsList && (
        <section
          ref={listSectionRef}
          id="students-panel-list-section"
          className={`w-full grow bg-white rounded-xl shadow-sm p-6 ${listSectionClassName}`}
        >
          <div
            id="students-panel-list-header"
            className="flex items-center justify-between mb-4 gap-3"
          >
            <h3 id="students-panel-list-title" className="text-xl font-bold text-slate-800">
              Liste des Élèves
            </h3>
            <button
              type="button"
              onClick={handleDeleteAllStudents}
              title="Supprimer tous les élèves"
              disabled={!selectedClassId || students.length === 0 || deletingAllStudents}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-rose-600 text-white rounded-sm hover:bg-rose-700 disabled:opacity-60"
            >
              <DeleteAllIcon />
              {deletingAllStudents ? "Suppression..." : ""}
            </button>
          </div>

          {!selectedClassId ? (
            <p className="text-slate-500 text-sm">
              Sélectionnez une classe pour afficher les élèves.
            </p>
          ) : loadingStudents ? (
            <p className="text-slate-500 text-sm">Chargement...</p>
          ) : students.length === 0 ? (
            <p className="text-slate-500 text-sm">Aucun élève trouvé pour cette classe.</p>
          ) : (
            <ul id="students-panel-list" className="space-y-3">
              {students.map((student) => (
                <li
                  ref={registerStudentRowRef(student.id)}
                  id={`student-row-${student.id}`}
                  key={student.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectStudent(student)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      handleSelectStudent(student);
                    }
                  }}
                  className={`border rounded-lg p-3 cursor-pointer ${
                    String(selectedStudentId) === String(student.id)
                      ? "border-indigo-400 bg-indigo-50"
                      : "border-slate-200"
                  }`}
                >
                  <div
                    id={`student-row-actions-${student.id}`}
                    className="flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">
                        {student.firstname} {student.name}
                      </p>
                      <p className="text-sm text-slate-500">
                        Groupe : {student.group_name || "Aucun"}
                      </p>
                    </div>
                    {String(selectedStudentId) === String(student.id) && (
                      <div
                        id={`student-row-selected-actions-${student.id}`}
                        className="flex items-center gap-2"
                      >
                        <button
                          id={`student-row-delete-button-${student.id}`}
                          type="button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            handleDeleteStudent(student);
                          }}
                          title="Supprimer l'élève"
                          disabled={
                            deletingStudentId === String(student.id) ||
                            deletingAllStudents ||
                            editingStudentId === String(student.id)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-rose-600 text-white rounded-sm hover:bg-rose-700 disabled:opacity-60"
                        >
                          <DeleteIcon />
                          {deletingStudentId === String(student.id) ? "Suppression..." : ""}
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {shouldRenderEditSection && (
        <section
          ref={editSectionRef}
          id="students-panel-edit-section"
          style={editSectionStyle}
          className={`w-full grow bg-white rounded-xl shadow-sm p-6 ${editSectionAlignmentClassName} lg:basis-1/3 lg:max-w-[33.333333%]`}
        >
          <h3
            ref={editTitleRef}
            id="students-panel-edit-title"
            className="text-xl font-bold text-slate-800 mb-4"
          >
            Modifier l'élève
          </h3>

          <form id="students-panel-edit-form" onSubmit={handleEditStudent} className="space-y-4">
            <div id="students-panel-edit-lastname-field">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Nom</label>
              <input
                type="text"
                value={editStudentName}
                onChange={(e) => setEditStudentName(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
                placeholder="Ex: Dupont"
              />
            </div>

            <div id="students-panel-edit-firstname-field">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Prénom</label>
              <input
                type="text"
                value={editStudentFirstname}
                onChange={(e) => setEditStudentFirstname(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
                placeholder="Ex: Alice"
              />
            </div>

            <div id="students-panel-edit-group-field">
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Groupe actuel
              </label>
              <p className="w-full border border-slate-200 bg-slate-50 rounded-lg px-3 py-2 text-sm text-slate-700">
                {selectedStudent.group_name || "Aucun"}
              </p>
            </div>

            <div id="students-panel-edit-actions" className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={editingStudentId === String(selectedStudent.id) || deletingAllStudents}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-60"
              >
                <EditIcon />
                {editingStudentId === String(selectedStudent.id) ? "Modification..." : "Modifier"}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
};

export default StudentsManagementPanel;
