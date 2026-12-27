import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ClassesManagementPanel, {
  buildClassUpdateRequest,
} from "./ClassesManagementPanel";

const sampleTeachers = [
  { id: 1, name: "Mme Martin" },
  { id: 2, name: "M. Dupont" },
];

const sampleClasses = [
  { id: 10, name: "CE1 A", teacher_id: 1 },
  { id: 11, name: "CE2 B", teacher_id: null },
];

describe("ClassesManagementPanel - Helpers métier", () => {
  it("détecte l'absence de modification", () => {
    expect(
      buildClassUpdateRequest(sampleClasses[0], { name: " CE1 A ", teacherId: "1" })
    ).toEqual({ unchanged: true });

    expect(
      buildClassUpdateRequest(sampleClasses[1], { name: "CE2 B", teacherId: "" })
    ).toEqual({ unchanged: true });
  });

  it("construit un payload valide pour le renommage ou la dissociation d'enseignant", () => {
    expect(
      buildClassUpdateRequest(sampleClasses[0], { name: "CE1-CE2", teacherId: "" })
    ).toEqual({
      unchanged: false,
      payload: {
        name: "CE1-CE2",
        teacher_id: null,
      },
    });
  });

  it("rejette un nom vide ou un teacher_id invalide", () => {
    expect(() =>
      buildClassUpdateRequest(sampleClasses[0], { name: "   ", teacherId: "1" })
    ).toThrow("Le nom de la classe est obligatoire");

    expect(() =>
      buildClassUpdateRequest(sampleClasses[0], { name: "CE1 A", teacherId: "abc" })
    ).toThrow("teacher_id invalide");
  });
});

describe("ClassesManagementPanel - Rendu", () => {
  it("rend le formulaire, la liste avec l'enseignant associé et la section d'édition", () => {
    const html = renderToStaticMarkup(
      <ClassesManagementPanel
        classes={sampleClasses}
        teachers={sampleTeachers}
        initialShowList
        initialSelectedClassId="10"
        hideTitle
      />
    );

    expect(html).toContain('id="classes-panel-root"');
    expect(html).toContain('id="classes-panel-form-section"');
    expect(html).toContain('id="classes-panel-list-section"');
    expect(html).toContain('id="class-row-10"');
    expect(html).toContain("Enseignant associé: Mme Martin");
    expect(html).toContain("Enseignant associé: Aucun");
    expect(html).toContain('id="classes-panel-edit-section"');
    expect(html).toMatch(
      /id="classes-panel-edit-section"[^>]*class="[^"]*lg:self-start[^"]*lg:mt-\[var\(--aligned-panel-offset,0px\)\][^"]*"/
    );
    expect(html).toContain('value="CE1 A"');
  });
});
