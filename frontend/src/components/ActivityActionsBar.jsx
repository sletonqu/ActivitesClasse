import React from "react";
import ActivityIconButton from "./ActivityIconButton";

const ActivityActionsBar = ({
  id,
  as = "div",
  className = "flex flex-wrap justify-center gap-3",
  actions = [],
}) => {
  const Container = as;
  const fallbackKeyPrefix = id || "activity-actions";
  const resolvedClassName = className?.includes("mt-auto")
    ? className
    : `mt-auto ${className || "flex flex-wrap justify-center gap-3"}`;

  return (
    <Container id={id} className={resolvedClassName}>
      {actions.map((action, index) => (
        <ActivityIconButton
          key={action.id || `${fallbackKeyPrefix}-${index}`}
          {...action}
        />
      ))}
    </Container>
  );
};

export default ActivityActionsBar;
