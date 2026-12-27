import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ActivitiesManagementPanel, {
  buildActivityPayload,
  buildTemplateActivityForm,
  createEditFormFromActivity,
  createEmptyActivityForm,
} from "./ActivitiesManagementPanel";

const sampleActivities = [
  {
    id: 1,
    title: "Addition posée",
    description: "Additions en colonnes",
    discipline: "Mathématiques",
    category: "Calcul",
    status: "Active",
    js_file: "src/activities/AdditionActivity.js",
    content: { levels: { niveau1: { label: "Niveau 1" } } },
  },
  {
    id: 2,
    title: "Trier les mots",
    description: "Noms et verbes",
    discipline: "Français",
    category: "Grammaire",
    status: "Inactive",
    js_file: "src/activities/SentenceWordClassificationActivity.js",
    content: "{}",
  },
  {
    id: 3,
    title: "Tableau blanc",
    description: "Outil de classe",
    discipline: "Outils",
    category: "TNI",
    status: "Active",
    js_file: "src/activities/InteractiveWhiteboardActivity.js",
    content: "{}",
  },
  {
    id: 4,
    title: "Découverte du monde",
    description: "Quiz sciences",
    discipline: "Questionner le monde",
    category: "Sciences",
    status: "Active",
    js_file: "src/activities/CustomActivity.js",
    content: "{}",
  },
];

describe("ActivitiesManagementPanel - Helpers métier", () => {
  it("construit un payload valide et nettoie les champs", () => {
    const payload = buildActivityPayload({
      title: "  Mon activité  ",
      description: "  Consigne  ",
      discipline: "  Français ",
      category: "",
      status: "Active",
      jsFile: "src/activities/AdditionActivity.js",
      contentText: '{"levels": {}}',
    });

    expect(payload).toEqual({
      title: "Mon activité",
      description: "Consigne",
      content: { levels: {} },
      status: "Active",
      js_file: "src/activities/AdditionActivity.js",
      discipline: "Français",
      category: null,
    });
  });

  it("refuse un titre vide et accepte un contenu JSON vide comme objet vide", () => {
    expect(() =>
      buildActivityPayload({
        ...createEmptyActivityForm(),
        title: "   ",
      })
    ).toThrow("Le titre de l'activité est obligatoire");

    const payload = buildActivityPayload({
      ...createEmptyActivityForm(),
      title: "Test",
      contentText: "   ",
    });
    expect(payload.content).toEqual({});
  });

  it("rejette un JSON invalide", () => {
    expect(() =>
      buildActivityPayload({
        ...createEmptyActivityForm(),
        title: "Test",
        contentText: "{invalide",
      })
    ).toThrow();
  });

  it("prépare le formulaire à partir d'un modèle IA et d'une activité existante", () => {
    const templateForm = buildTemplateActivityForm({
      content: { sentences: ["Le chat dort."] },
    });
    expect(templateForm.title).toBe("Classification des mots d'une phrase");
    expect(templateForm.discipline).toBe("Français");
    expect(templateForm.category).toBe("Grammaire");
    expect(templateForm.jsFile).toBe("src/activities/SentenceWordClassificationActivity.js");
    expect(JSON.parse(templateForm.contentText)).toEqual({ sentences: ["Le chat dort."] });

    const editForm = createEditFormFromActivity(sampleActivities[0]);
    expect(editForm.title).toBe("Addition posée");
    expect(editForm.jsFile).toBe("src/activities/AdditionActivity.js");
    expect(JSON.parse(editForm.contentText)).toEqual(sampleActivities[0].content);
  });
});

describe("ActivitiesManagementPanel - Rendu Admin et Enseignant", () => {
  it("rend le formulaire d'ajout, la liste, les actions de suppression et l'éditeur en mode Admin", () => {
    const html = renderToStaticMarkup(
      <ActivitiesManagementPanel
        activities={sampleActivities}
        allowCreate
        allowDelete
        initialShowList
        initialSelectedActivityId="1"
        hideTitle
      />
    );

    expect(html).toContain('id="activities-panel-root"');
    expect(html).toContain('id="activities-panel-form-section"');
    expect(html).toContain('id="activities-panel-add-form"');
    expect(html).toContain('id="activities-panel-title-field"');
    expect(html).toContain('id="activities-panel-content-field"');
    expect(html).toContain('id="disciplines-list"');
    expect(html).toContain('id="categories-list"');
    expect(html).toContain('id="activities-panel-list-section"');
    expect(html).toContain('id="activities-panel-delete-all-button"');
    expect(html).toContain('id="activity-delete-button-1"');
    expect(html).toContain('id="activities-panel-edit-section"');
    expect(html).toContain('id="activities-panel-edit-form"');
    expect(html).toContain('id="activities-panel-edit-title-field"');
    expect(html).toContain('value="Addition posée"');
  });

  it("rend uniquement la liste et l'éditeur sans boutons de suppression en mode Enseignant", () => {
    const html = renderToStaticMarkup(
      <ActivitiesManagementPanel
        activities={sampleActivities}
        alwaysShowList
        initialSelectedActivityId="2"
        hideTitle
      />
    );

    expect(html).not.toContain('id="activities-panel-form-section"');
    expect(html).not.toContain('id="activities-panel-add-form"');
    expect(html).not.toContain('id="activities-panel-delete-all-button"');
    expect(html).not.toContain('id="activity-delete-button-2"');
    expect(html).toContain('id="disciplines-list"');
    expect(html).toContain('id="categories-list"');
    expect(html).toContain('id="activities-panel-list-section"');
    expect(html).toContain('id="activities-panel-edit-section"');
    expect(html).toMatch(
      /id="activities-panel-edit-section"[^>]*class="[^"]*lg:self-start[^"]*lg:mt-\[var\(--aligned-panel-offset,0px\)\][^"]*"/
    );
    expect(html).toContain('value="Trier les mots"');
  });

  it("applique le code couleur de discipline aux cartes et étiquettes comme dans la vue Résultats", () => {
    const html = renderToStaticMarkup(
      <ActivitiesManagementPanel
        activities={sampleActivities}
        alwaysShowList
        initialSelectedActivityId="1"
        hideTitle
      />
    );

    // Mathématiques (sélectionnée) : fond emerald-100 et étiquette emerald-200
    expect(html).toMatch(
      /id="activity-card-1"[^>]*class="[^"]*bg-emerald-100[^"]*border-emerald-400[^"]*"/
    );
    expect(html).toMatch(
      /id="activity-card-discipline-1"[^>]*class="[^"]*bg-emerald-200[^"]*text-emerald-800[^"]*"[^>]*>Mathématiques - Calcul<\/span>/
    );

    // Français (non sélectionnée) : fond sky-50 et étiquette sky-200
    expect(html).toMatch(
      /id="activity-card-2"[^>]*class="[^"]*bg-sky-50[^"]*border-sky-200[^"]*"/
    );
    expect(html).toMatch(
      /id="activity-card-discipline-2"[^>]*class="[^"]*bg-sky-200[^"]*text-sky-800[^"]*"[^>]*>Français - Grammaire<\/span>/
    );

    // Outils : fond amber-50 et étiquette amber-200
    expect(html).toMatch(
      /id="activity-card-3"[^>]*class="[^"]*bg-amber-50[^"]*border-amber-200[^"]*"/
    );
    expect(html).toMatch(
      /id="activity-card-discipline-3"[^>]*class="[^"]*bg-amber-200[^"]*text-amber-800[^"]*"[^>]*>Outils - TNI<\/span>/
    );

    // Autre discipline : fond violet-50 et étiquette violet-200
    expect(html).toMatch(
      /id="activity-card-4"[^>]*class="[^"]*bg-violet-50[^"]*border-violet-200[^"]*"/
    );
    expect(html).toMatch(
      /id="activity-card-discipline-4"[^>]*class="[^"]*bg-violet-200[^"]*text-violet-800[^"]*"[^>]*>Questionner le monde - Sciences<\/span>/
    );
  });

  it("déduit la couleur de discipline via js_file si discipline n'est pas renseignée", () => {
    const html = renderToStaticMarkup(
      <ActivitiesManagementPanel
        activities={[
          {
            id: 99,
            title: "Ranger des nombres",
            discipline: "",
            category: "Numération",
            status: "Active",
            js_file: "src/activities/SortNumbersActivity.js",
            content: "{}",
          },
        ]}
        alwaysShowList
        hideTitle
      />
    );

    expect(html).toMatch(
      /id="activity-card-99"[^>]*class="[^"]*bg-emerald-50[^"]*border-emerald-200[^"]*"/
    );
    expect(html).toMatch(
      /id="activity-card-discipline-99"[^>]*class="[^"]*bg-emerald-200[^"]*text-emerald-800[^"]*"[^>]*>Mathématiques - Numération<\/span>/
    );
  });

  it("trie les activités par discipline puis par ordre alphabétique", () => {
    const unsortedActivities = [
      { id: 10, title: "Tableau blanc", discipline: "Outils", status: "Active" },
      { id: 11, title: "Écriture de nombres", discipline: "Mathématiques", status: "Active" },
      { id: 12, title: "Verbes du 1er groupe", discipline: "Français", status: "Active" },
      { id: 13, title: "Addition posée", discipline: "Mathématiques", status: "Active" },
      { id: 14, title: "Accord sujet-verbe", discipline: "Français", status: "Active" },
      { id: 15, title: "Découverte du monde", discipline: "Questionner le monde", status: "Active" },
      { id: 16, title: "Chronomètre", discipline: "Outils", status: "Active" },
    ];

    const html = renderToStaticMarkup(
      <ActivitiesManagementPanel
        activities={unsortedActivities}
        alwaysShowList
        hideTitle
      />
    );

    const renderedIds = [...html.matchAll(/id="activity-card-(\d+)"/g)].map((match) =>
      Number(match[1])
    );

    expect(renderedIds).toEqual([
      14, // Français : Accord sujet-verbe
      12, // Français : Verbes du 1er groupe
      13, // Mathématiques : Addition posée
      11, // Mathématiques : Écriture de nombres
      16, // Outils : Chronomètre
      10, // Outils : Tableau blanc
      15, // Autre (Questionner le monde) : Découverte du monde
    ]);
  });
});
