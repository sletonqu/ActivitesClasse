import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ResultsManagementPanel, {
  getActivityLabelFromList,
  getResultLevelLabelFromActivities,
} from "./ResultsManagementPanel";

const sampleActivities = [
  {
    id: 10,
    title: "Conjugaison présent",
    content: { levels: { niv1: { label: "Niveau 1 - Verbes en -er" } } },
  },
  {
    id: 11,
    title: "Additions",
    content: JSON.stringify({ levels: { facile: { label: "Facile" } } }),
  },
];

const sampleStudents = [
  { id: 1, firstname: "Alice", name: "Dupont", group_id: 2 },
];

const sampleGroups = [{ id: 2, name: "Groupe Bleu" }];

describe("ResultsManagementPanel - Helpers métier", () => {
  it("résout le titre de l'activité ou un libellé de secours", () => {
    expect(getActivityLabelFromList(sampleActivities, 10)).toBe("Conjugaison présent");
    expect(getActivityLabelFromList(sampleActivities, 999)).toBe("Activité inconnue");
  });

  it("résout le libellé de niveau depuis le résultat ou le JSON d'activité", () => {
    expect(
      getResultLevelLabelFromActivities(sampleActivities, {
        activity_id: 10,
        activity_level: "niv1",
        activity_level_label: "Label direct",
      })
    ).toBe("Label direct");

    expect(
      getResultLevelLabelFromActivities(sampleActivities, {
        activity_id: 10,
        activity_level: "niv1",
      })
    ).toBe("Niveau 1 - Verbes en -er");

    expect(
      getResultLevelLabelFromActivities(sampleActivities, {
        activity_id: 11,
        activity_level: "facile",
      })
    ).toBe("Facile");
  });
});

describe("ResultsManagementPanel - Rendu", () => {
  it("rend les filtres et la liste des résultats d'un élève", () => {
    const html = renderToStaticMarkup(
      <ResultsManagementPanel
        selectedClassId="5"
        students={sampleStudents}
        groups={sampleGroups}
        activities={sampleActivities}
        initialSelectedStudentId="1"
        initialResults={[
          {
            id: 42,
            student_id: 1,
            activity_id: 10,
            activity_level: "niv1",
            score: 18,
            completed_at: "2026-11-20T10:00:00Z",
          },
        ]}
        hideTitle
      />
    );

    expect(html).toContain('id="results-panel-root"');
    expect(html).toContain('id="results-panel-filters"');
    expect(html).toContain('id="result-row-42"');
    expect(html).toContain("Conjugaison présent");
    expect(html).toContain("Niveau : Niveau 1 - Verbes en -er");
    expect(html).toContain("Score: 18/20");
  });
});
