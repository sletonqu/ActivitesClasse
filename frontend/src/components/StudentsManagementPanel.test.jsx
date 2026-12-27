import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import StudentsManagementPanel, {
  buildStudentUpdateRequest,
} from "./StudentsManagementPanel";

const sampleStudents = [
  { id: 1, firstname: "Alice", name: "Dupont", class_id: 5, group_id: 2, group_name: "Groupe Bleu" },
  { id: 2, firstname: "Léo", name: "Martin", class_id: 5, group_id: null, group_name: null },
];

describe("StudentsManagementPanel - Helpers métier", () => {
  it("détecte l'absence de modification", () => {
    expect(
      buildStudentUpdateRequest(sampleStudents[0], { name: " Dupont ", firstname: "Alice" })
    ).toEqual({ unchanged: true });
  });

  it("construit un payload valide en préservant class_id et group_id", () => {
    expect(
      buildStudentUpdateRequest(sampleStudents[0], { name: "Durand", firstname: "Alice" })
    ).toEqual({
      unchanged: false,
      payload: {
        name: "Durand",
        firstname: "Alice",
        class_id: 5,
        group_id: 2,
      },
    });

    expect(
      buildStudentUpdateRequest(sampleStudents[1], { name: "Martin", firstname: "Lucas" })
    ).toEqual({
      unchanged: false,
      payload: {
        name: "Martin",
        firstname: "Lucas",
        class_id: 5,
        group_id: null,
      },
    });
  });

  it("refuse un nom ou prénom vide", () => {
    expect(() =>
      buildStudentUpdateRequest(sampleStudents[0], { name: "  ", firstname: "Alice" })
    ).toThrow("Les champs nom et prénom sont obligatoires");
  });
});

describe("StudentsManagementPanel - Rendu", () => {
  it("rend le formulaire, la liste des élèves et la section d'édition", () => {
    const html = renderToStaticMarkup(
      <StudentsManagementPanel
        selectedClassId="5"
        students={sampleStudents}
        initialShowList
        initialSelectedStudentId="1"
        hideTitle
      />
    );

    expect(html).toContain('id="students-panel-root"');
    expect(html).toContain('id="students-panel-form-section"');
    expect(html).toContain('id="students-panel-list-section"');
    expect(html).toContain('id="student-row-1"');
    expect(html).toContain("Groupe : Groupe Bleu");
    expect(html).toContain('id="students-panel-edit-section"');
    expect(html).toMatch(
      /id="students-panel-edit-section"[^>]*class="[^"]*lg:self-start[^"]*lg:mt-\[var\(--aligned-panel-offset,0px\)\][^"]*"/
    );
    expect(html).toContain('value="Dupont"');
    expect(html).toContain('value="Alice"');
  });
});
