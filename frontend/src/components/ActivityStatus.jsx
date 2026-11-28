import React from "react";

function clampPercent(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return 0;
  }

  return Math.min(100, Math.max(0, Math.round(numericValue)));
}

const ActivityStatus = ({
  id,
  progressBarId,
  progressPercent = 0,
  label = "Progression de l'activité",
  className = "",
  innerClassName = "",
  barClassName = "",
}) => {
  const safeProgressPercent = clampPercent(progressPercent);

  return (
    <section
      id={id}
      className={className || "w-full h-3.5 bg-slate-200/90 overflow-hidden rounded-t-none rounded-b-xl border-x border-b border-indigo-200/60"}
      aria-label={label}
    >
      <span className="sr-only">{label} : {safeProgressPercent}%</span>
      <div className={innerClassName || "w-full h-full rounded-t-none rounded-b-xl overflow-hidden"}>
        <div
          id={progressBarId}
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={safeProgressPercent}
          className={barClassName || "h-full rounded-t-none rounded-b-xl bg-linear-to-r from-sky-500 to-indigo-600 transition-all duration-300"}
          style={{ width: `${safeProgressPercent}%` }}
        />
      </div>
    </section>
  );
};

export default ActivityStatus;
