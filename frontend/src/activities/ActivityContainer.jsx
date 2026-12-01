import React, { Suspense, lazy } from "react";
import {
  ACTIVITY_REGISTRY,
  DEFAULT_FALLBACK_ACTIVITY_ID,
  getActivityRegistryAliases,
} from "./registry";

const componentRegistry = {};
let DefaultFallbackActivity = null;

for (const entry of ACTIVITY_REGISTRY) {
  const LazyActivityComponent = lazy(entry.loader);

  for (const alias of getActivityRegistryAliases(entry)) {
    componentRegistry[alias] = LazyActivityComponent;
  }

  if (entry.id === DEFAULT_FALLBACK_ACTIVITY_ID) {
    DefaultFallbackActivity = LazyActivityComponent;
  }
}

const resolveActivityComponent = (activityJsFile) => {
  if (!activityJsFile) return DefaultFallbackActivity;
  return componentRegistry[activityJsFile] || DefaultFallbackActivity;
};

const ActivityContainer = ({ student, content, onComplete, activityJsFile, activityProps = {} }) => {
  const SelectedActivityComponent = resolveActivityComponent(activityJsFile);

  return (
    <div
      id="activity-container-wrapper"
      className="mx-auto mt-0 w-full min-w-0 flex-1 flex flex-col h-full"
    >
      <div
        id="activity-container"
        className="activity-print-zone mx-auto w-full min-w-0 max-w-full flex-1 flex flex-col overflow-x-auto rounded-lg bg-white px-1.5 pt-1.5 pb-0 shadow-sm sm:px-2 sm:pt-2 sm:pb-0 print:max-w-[300mm] print:overflow-visible print:p-6"
      >
        <Suspense
          fallback={
            <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 py-12 text-slate-500">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent" />
              <p className="text-sm font-medium">Chargement de l'activité...</p>
            </div>
          }
        >
          <SelectedActivityComponent
            key={activityProps?.activityId ? `activity-comp-${activityProps.activityId}` : undefined}
            student={student}
            content={content}
            onComplete={onComplete}
            {...activityProps}
          />
        </Suspense>
      </div>
    </div>
  );
};

export default ActivityContainer;
