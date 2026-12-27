import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import VocabularyCreatorPanel, { SEQUENCES_PER_PAGE } from "./VocabularyCreatorPanel";

const buildDummySequences = (count) =>
  Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    title: `T2S${idx + 1}`,
    level: "CE2",
    theme: "",
    status: "active",
    position: idx + 1,
    words: [{ id: (idx + 1) * 10, word: `mot${idx + 1}`, definition: `Définition ${idx + 1}` }],
  }));

describe("VocabularyCreatorPanel - Visibilité des boutons de création d'activité", () => {
  const dummySequences = [
    {
      id: 42,
      title: "Les animaux de la forêt",
      level: "CE1",
      theme: "Nature",
      status: "active",
      position: 1,
      words: [
        { id: 1, word: "renard", definition: "Un animal rusé" },
        { id: 2, word: "blaireau", definition: "Un animal nocturne" },
      ],
    },
  ];

  it("affiche les boutons de création d'activité globale et ciblée lorsque isAdmin est vrai", () => {
    const html = renderToStaticMarkup(
      <VocabularyCreatorPanel
        isAdmin={true}
        initialSequences={dummySequences}
        hideTitle
      />
    );

    // Bouton de création globale en haut
    expect(html).toContain('id="vocabulary-creator-create-global-activity-button"');
    // Bouton de création d'activité par séquence
    expect(html).toContain('id="vocabulary-sequence-activity-button-42"');
    // Boutons de gestion de séquence toujours présents
    expect(html).toContain('id="vocabulary-sequence-eval-button-42"');
    expect(html).toContain('id="vocabulary-sequence-edit-button-42"');
  });

  it("masque les boutons de création d'activité lorsque isAdmin est faux (vue Enseignant)", () => {
    const html = renderToStaticMarkup(
      <VocabularyCreatorPanel
        isAdmin={false}
        initialSequences={dummySequences}
        hideTitle
      />
    );

    // Les boutons de création d'activité ne doivent PAS être rendus
    expect(html).not.toContain('id="vocabulary-creator-create-global-activity-button"');
    expect(html).not.toContain('id="vocabulary-sequence-activity-button-42"');
    // En revanche, les boutons d'évaluation et de modification restent accessibles à l'enseignant
    expect(html).toContain('id="vocabulary-sequence-eval-button-42"');
    expect(html).toContain('id="vocabulary-sequence-edit-button-42"');
  });
});

describe("VocabularyCreatorPanel - Pagination par lots de 6 séquences (30+ séquences)", () => {
  it("n'affiche pas la barre de pagination lorsqu'il y a 6 séquences ou moins", () => {
    const sequences = buildDummySequences(6);
    const html = renderToStaticMarkup(
      <VocabularyCreatorPanel initialSequences={sequences} hideTitle />
    );

    expect(SEQUENCES_PER_PAGE).toBe(6);
    expect(html).toContain('id="vocabulary-sequence-card-1"');
    expect(html).toContain('id="vocabulary-sequence-card-6"');
    expect(html).not.toContain('id="vocabulary-sequences-pagination"');
  });

  it("affiche uniquement les 6 premières séquences sur la page 1 parmi 30 séquences", () => {
    const sequences = buildDummySequences(30);
    const html = renderToStaticMarkup(
      <VocabularyCreatorPanel initialSequences={sequences} initialPage={1} hideTitle />
    );

    expect(html).toContain("Séquences enregistrées (30)");
    expect(html).toContain('id="vocabulary-sequence-card-1"');
    expect(html).toContain('id="vocabulary-sequence-card-6"');
    expect(html).not.toContain('id="vocabulary-sequence-card-7"');
    expect(html).toContain('id="vocabulary-sequences-pagination"');
    expect(html).toContain('id="vocabulary-sequences-prev-page-button"');
    expect(html).toContain('id="vocabulary-sequences-next-page-button"');
    expect(html).toContain("Séquences 1 à 6 sur 30 • Page 1 / 5");
    expect(html).toContain("◀ 6 précédentes");
    expect(html).toContain("6 suivantes ▶");
  });

  it("affiche les séquences 7 à 12 sur la page 2 avec le bouton Monter actif sur la 7e séquence", () => {
    const sequences = buildDummySequences(30);
    const html = renderToStaticMarkup(
      <VocabularyCreatorPanel initialSequences={sequences} initialPage={2} hideTitle />
    );

    expect(html).not.toContain('id="vocabulary-sequence-card-6"');
    expect(html).toContain('id="vocabulary-sequence-card-7"');
    expect(html).toContain('id="vocabulary-sequence-card-12"');
    expect(html).not.toContain('id="vocabulary-sequence-card-13"');
    expect(html).toContain("Séquences 7 à 12 sur 30 • Page 2 / 5");
    // Le bouton Monter de la séquence #7 (globalIndex = 6) ne doit pas être désactivé
    expect(html).not.toMatch(/id="vocabulary-sequence-move-up-button-7"[^>]*\sdisabled=""/);
  });

  it("affiche les séquences 25 à 30 sur la dernière page (page 5 / 5)", () => {
    const sequences = buildDummySequences(30);
    const html = renderToStaticMarkup(
      <VocabularyCreatorPanel initialSequences={sequences} initialPage={5} hideTitle />
    );

    expect(html).toContain('id="vocabulary-sequence-card-25"');
    expect(html).toContain('id="vocabulary-sequence-card-30"');
    expect(html).not.toContain('id="vocabulary-sequence-card-24"');
    expect(html).toContain("Séquences 25 à 30 sur 30 • Page 5 / 5");
    expect(html).toMatch(/id="vocabulary-sequences-next-page-button"[^>]*\sdisabled=""/);
    expect(html).toMatch(/id="vocabulary-sequence-move-down-button-30"[^>]*\sdisabled=""/);
  });
});
