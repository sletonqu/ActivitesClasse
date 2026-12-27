import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import GroupManagementPanel from "./GroupManagementPanel";

describe("GroupManagementPanel - Gestion des couleurs et affectations", () => {
  const dummyGroup = { id: 1, name: "Groupe Alpha", color: "#3b82f6", student_count: 2 };
  const dummyGroups = [
    dummyGroup,
    { id: 2, name: "Groupe Bêta", color: "#10b981", student_count: 1 },
  ];
  const dummyStudents = [
    { id: 10, firstname: "Alice", name: "Dupont", group_id: 1 },
    { id: 11, firstname: "Léo", name: "Martin", group_id: null },
  ];

  it("affiche la pastille de couleur sur les lignes de groupe de la liste", () => {
    const html = renderToStaticMarkup(
      <GroupManagementPanel
        groups={dummyGroups}
        students={dummyStudents}
        selectedClassId="1"
        initialShowList={true}
      />
    );

    expect(html).toContain('id="group-row-color-1"');
    expect(html).toContain('id="group-row-color-2"');
    expect(html).toContain("background-color:#3b82f6");
    expect(html).toContain("background-color:#10b981");
  });

  it("affiche la section couleur, le bouton de palette et dérive élèves du groupe / disponibles", () => {
    const html = renderToStaticMarkup(
      <GroupManagementPanel
        groups={dummyGroups}
        students={dummyStudents}
        selectedClassId="1"
        initialShowList={true}
        initialSelectedGroupId="1"
      />
    );

    expect(html).toContain('id="groups-panel-students-section"');
    expect(html).toMatch(
      /id="groups-panel-students-section"[^>]*class="[^"]*lg:self-start[^"]*lg:mt-\[var\(--aligned-panel-offset,0px\)\][^"]*"/
    );
    expect(html).toContain('id="groups-panel-color-section"');
    expect(html).toContain('id="groups-panel-open-palette-btn"');
    expect(html).toContain('id="groups-panel-current-color-dot"');
    expect(html).toContain('id="groups-panel-current-color-label"');
    expect(html).toContain("#3b82f6");
    expect(html).toContain('id="groups-panel-selected-group-badge"');
    expect(html).toContain('id="group-student-row-10"');
    expect(html).toContain("Alice Dupont");
    expect(html).toContain("Léo Martin");
  });

  it("utilise la couleur grise par défaut si le groupe n'a pas de couleur définie", () => {
    const uncoloredGroup = { id: 3, name: "Sans couleur", student_count: 0 };
    const html = renderToStaticMarkup(
      <GroupManagementPanel
        groups={[uncoloredGroup]}
        students={[]}
        selectedClassId="1"
        initialShowList={true}
        initialSelectedGroupId="3"
      />
    );

    expect(html).toContain('id="groups-panel-current-color-label"');
    expect(html).toContain("#6b7280");
    expect(html).toContain("background-color:#6b7280");
  });
});
