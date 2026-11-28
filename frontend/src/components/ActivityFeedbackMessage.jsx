import React from "react";

const TONE_CLASSES = {
  success: "border-emerald-300 bg-emerald-50 text-emerald-900",
  error: "border-rose-300 bg-rose-50 text-rose-900",
  warning: "border-amber-300 bg-amber-50 text-amber-900",
  info: "border-sky-300 bg-sky-50 text-sky-900",
};

/**
 * Composant de message de feedback standard pour les activités interactives.
 * Positionné au-dessus de ActivityActionsBar, avec transition d'opacité (useAutoDismissMessage).
 *
 * @param {Object} props
 * @param {string} props.id - Identifiant DOM
 * @param {boolean} [props.show=true] - Visibilité du message
 * @param {boolean} [props.fade=false] - Déclenche la disparition progressive (opacity-0)
 * @param {'success'|'error'|'warning'|'info'|boolean} [props.tone='info'] - Variante de couleur ou booléen de réussite
 * @param {string} [props.message] - Texte du feedback
 * @param {React.ReactNode} [props.children] - Contenu alternatif au texte
 * @param {string} [props.className] - Surcharge de style Tailwind
 */
const ActivityFeedbackMessage = ({
  id,
  show = true,
  fade = false,
  tone = "info",
  message,
  children,
  className = "",
}) => {
  if (!show) return null;

  const content = message || children;
  if (!content) return null;

  const resolvedToneKey = typeof tone === "boolean"
    ? (tone ? "success" : "error")
    : tone;
  const toneClass = TONE_CLASSES[resolvedToneKey] || TONE_CLASSES.info;

  const baseClasses = `rounded-2xl border-2 px-4 py-2.5 sm:py-3 text-center text-sm sm:text-base font-extrabold shadow-xs transition-opacity duration-500 ${toneClass} ${
    fade ? "opacity-0" : "opacity-100"
  }`;

  return (
    <div
      id={id}
      role="status"
      aria-live="polite"
      className={className ? `${baseClasses} ${className}` : baseClasses}
    >
      {content}
    </div>
  );
};

export default ActivityFeedbackMessage;
