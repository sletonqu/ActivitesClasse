import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import TeachersManagementPanel, {
  buildTeacherUpdateRequest,
} from "./TeachersManagementPanel";

const sampleTeachers = [
  { id: 1, name: "Mme Martin", email: "martin@ecole.local", password: "secret" },
  { id: 2, name: "M. Dupont", email: "dupont@ecole.local", password: "pass" },
];

const sampleClasses = [
  { id: 10, name: "CE1 A", teacher_id: 1 },
  { id: 11, name: "CE2 B", teacher_id: null },
];

describe("TeachersManagementPanel - Helpers métier", () => {
  it("détecte l'absence de modification lorsqu'aucun champ n'a changé", () => {
    const result = buildTeacherUpdateRequest(sampleTeachers[0], {
      name: " Mme Martin ",
      email: "martin@ecole.local",
      password: "",
    });
    expect(result).toEqual({ unchanged: true });
  });

  it("construit un payload valide et conserve le mot de passe existant si laissé vide", () => {
    const result = buildTeacherUpdateRequest(sampleTeachers[0], {
      name: "Mme Martin-Leroy",
      email: "martin@ecole.local",
      password: "",
    });
    expect(result).toEqual({
      unchanged: false,
      payload: {
        name: "Mme Martin-Leroy",
        email: "martin@ecole.local",
        password: "secret",
      },
    });
  });

  it("rejette les champs obligatoires manquants", () => {
    expect(() =>
      buildTeacherUpdateRequest(sampleTeachers[0], {
        name: " ",
        email: "martin@ecole.local",
        password: "",
      })
    ).toThrow("Les champs nom et email sont obligatoires");

    expect(() =>
      buildTeacherUpdateRequest(
        { id: 3, name: "Sans MDP", email: "x@ecole.local", password: "" },
        { name: "Nouveau", email: "x@ecole.local", password: "" }
      )
    ).toThrow("Le mot de passe est obligatoire");
  });
});

describe("TeachersManagementPanel - Rendu", () => {
  it("rend le formulaire, la liste avec classes associées et la section d'édition", () => {
    const html = renderToStaticMarkup(
      <TeachersManagementPanel
        teachers={sampleTeachers}
        classes={sampleClasses}
        initialShowList
        initialSelectedTeacherId="1"
        hideTitle
      />
    );

    expect(html).toContain('id="teachers-panel-root"');
    expect(html).toContain('id="teachers-panel-form-section"');
    expect(html).toContain('id="teachers-panel-list-section"');
    expect(html).toContain('id="teacher-row-1"');
    expect(html).toContain("Classes associées : CE1 A");
    expect(html).toContain('id="teachers-panel-edit-section"');
    expect(html).toMatch(
      /id="teachers-panel-edit-section"[^>]*class="[^"]*lg:self-start[^"]*lg:mt-\[var\(--aligned-panel-offset,0px\)\][^"]*"/
    );
    expect(html).toContain('value="Mme Martin"');
    expect(html).toContain('value="martin@ecole.local"');
  });
});
