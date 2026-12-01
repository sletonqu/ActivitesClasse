import React from "react";
import { ACTIVITY_FILES } from "../utils/activityManagement";

const ActivityFormFields = ({
  idPrefix,
  values,
  onFieldChange,
  onOpenJsonEditor,
  showPlaceholders = false,
}) => {
  return (
    <>
      <div id={`${idPrefix}-title-field`}>
        <label className="block text-sm font-semibold text-slate-700 mb-1">Titre</label>
        <input
          type="text"
          value={values.title}
          onChange={(e) => onFieldChange("title", e.target.value)}
          className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
          placeholder={showPlaceholders ? "Ex: Nombres croissants" : undefined}
        />
      </div>

      <div id={`${idPrefix}-description-field`}>
        <label className="block text-sm font-semibold text-slate-700 mb-1">Description</label>
        <input
          type="text"
          value={values.description}
          onChange={(e) => onFieldChange("description", e.target.value)}
          className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
          placeholder={showPlaceholders ? "Description de l'activité" : undefined}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div id={`${idPrefix}-discipline-field`}>
          <label className="block text-sm font-semibold text-slate-700 mb-1">Discipline</label>
          <input
            type="text"
            value={values.discipline}
            onChange={(e) => onFieldChange("discipline", e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
            placeholder={showPlaceholders ? "Ex: Mathématiques" : undefined}
            autoComplete={showPlaceholders ? "on" : undefined}
            list="disciplines-list"
          />
        </div>

        <div id={`${idPrefix}-category-field`}>
          <label className="block text-sm font-semibold text-slate-700 mb-1">Catégorie</label>
          <input
            type="text"
            value={values.category}
            onChange={(e) => onFieldChange("category", e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
            placeholder={showPlaceholders ? "Ex: Calcul" : undefined}
            autoComplete={showPlaceholders ? "on" : undefined}
            list="categories-list"
          />
        </div>
      </div>

      <div id={`${idPrefix}-status-field`}>
        <label className="block text-sm font-semibold text-slate-700 mb-1">Statut</label>
        <select
          value={values.status}
          onChange={(e) => onFieldChange("status", e.target.value)}
          className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
        >
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
      </div>

      <div id={`${idPrefix}-js-file-field`}>
        <label className="block text-sm font-semibold text-slate-700 mb-1">Fichier JS de l'activité</label>
        <select
          value={values.jsFile}
          onChange={(e) => onFieldChange("jsFile", e.target.value)}
          className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-sky-400"
        >
          {ACTIVITY_FILES.map((file) => (
            <option key={file} value={file}>
              {file}
            </option>
          ))}
        </select>
      </div>

      <div id={`${idPrefix}-content-field`}>
        <label className="block text-sm font-semibold text-slate-700 mb-1">Contenu JSON</label>
        <button
          type="button"
          onClick={onOpenJsonEditor}
          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-3 text-left text-sm text-slate-700 shadow-xs transition hover:border-sky-400 hover:bg-sky-50"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium">Éditer le JSON</span>
            <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-700">
              Ouvrir
            </span>
          </div>
        </button>
      </div>
    </>
  );
};

export default ActivityFormFields;
