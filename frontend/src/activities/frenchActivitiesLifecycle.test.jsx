import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import AlphabeticalSortActivity from "./AlphabeticalSortActivity";
import WordClassificationActivity from "./WordClassificationActivity";
import SentenceWordClassificationActivity from "./SentenceWordClassificationActivity";
import HomophonesActivity from "./HomophonesActivity";
import VerbEndingCompletionActivity from "./VerbEndingCompletionActivity";
import VerbConjugationActivity from "./VerbConjugationActivity";
import FindVerbAndInfinitiveActivity from "./FindVerbAndInfinitiveActivity";
import VocabularyLearningActivity from "./VocabularyLearningActivity";

const FRENCH_ACTIVITIES = [
  {
    name: "AlphabeticalSortActivity",
    Component: AlphabeticalSortActivity,
    heroId: "alphabetical-sort-hero",
    statusId: "alphabetical-sort-status",
    actionsId: "alphabetical-sort-actions",
    restartId: "alphabetical-sort-restart",
    startsLoading: true,
  },
  {
    name: "WordClassificationActivity",
    Component: WordClassificationActivity,
    heroId: "word-classification-hero",
    statusId: "word-classification-status",
    actionsId: "word-classification-actions",
    restartId: "word-classification-restart-button",
    startsLoading: true,
  },
  {
    name: "SentenceWordClassificationActivity",
    Component: SentenceWordClassificationActivity,
    heroId: "sentence-word-classification-hero",
    statusId: "sentence-word-classification-status",
    actionsId: "sentence-word-classification-actions",
    restartId: "sentence-word-classification-restart-button",
    startsLoading: true,
  },
  {
    name: "HomophonesActivity",
    Component: HomophonesActivity,
    heroId: "homophones-hero",
    statusId: "homophones-status",
    actionsId: "homophones-actions",
    restartId: "homophones-restart-button",
    startsLoading: true,
  },
  {
    name: "VerbEndingCompletionActivity",
    Component: VerbEndingCompletionActivity,
    heroId: "verb-ending-completion-hero",
    statusId: "verb-ending-completion-status",
    actionsId: "verb-ending-completion-actions",
    restartId: "verb-ending-completion-restart-button",
    startsLoading: true,
  },
  {
    name: "VerbConjugationActivity",
    Component: VerbConjugationActivity,
    heroId: "verb-conjugation-hero",
    statusId: "verb-conjugation-status",
    actionsId: "verb-conjugation-actions",
    restartId: "verb-conjugation-restart-button",
    startsLoading: false,
  },
  {
    name: "FindVerbAndInfinitiveActivity",
    Component: FindVerbAndInfinitiveActivity,
    heroId: "find-verb-infinitive-hero",
    statusId: "find-verb-infinitive-status",
    actionsId: "find-verb-infinitive-actions",
    restartId: "find-verb-infinitive-restart-button",
    startsLoading: true,
  },
  {
    name: "VocabularyLearningActivity",
    Component: VocabularyLearningActivity,
    heroId: "vocabulary-learning-hero",
    statusId: "vocabulary-learning-status",
    actionsId: "vocabulary-learning-actions",
    restartId: "vocabulary-learning-restart-button",
    startsLoading: false,
  },
];

const dummyStudent = { id: 1, firstname: "Alice", name: "Dupont" };

describe("Contrat unifié des 8 activités Français (structure + 3 modes)", () => {
  for (const {
    name,
    Component,
    heroId,
    statusId,
    actionsId,
    restartId,
    startsLoading,
  } of FRENCH_ACTIVITIES) {
    it(`${name} respecte la structure Hero/Status/Actions et les règles des 3 modes`, () => {
      const disabledRestartPattern = new RegExp(
        `id="${restartId}"[^>]*\\sdisabled(?:=|[\\s>])`
      );

      // 1. Mode Démo : structure complète + bouton Recommencer actif (sauf chargement initial)
      const htmlDemo = renderToStaticMarkup(
        <Component student={null} content={{}} onComplete={() => {}} />
      );
      expect(htmlDemo).toContain(`id="${heroId}"`);
      expect(htmlDemo).toContain(`id="${statusId}"`);
      expect(htmlDemo).toContain(`id="${actionsId}"`);
      expect(htmlDemo).toContain(`id="${restartId}"`);
      if (!startsLoading) {
        expect(htmlDemo).not.toMatch(disabledRestartPattern);
      }

      // 2. Mode Élève Groupe en cours : bouton Recommencer verrouillé
      const htmlGroup = renderToStaticMarkup(
        <Component
          student={dummyStudent}
          content={{}}
          onComplete={() => {}}
          allStudentsCompleted={false}
          isFocusedMode={false}
        />
      );
      expect(htmlGroup).toMatch(disabledRestartPattern);

      // 3. Mode Élève Groupe (tous terminés) : tooltip de réinitialisation (+ actif si non en chargement)
      const htmlGroupDone = renderToStaticMarkup(
        <Component
          student={dummyStudent}
          content={{}}
          onComplete={() => {}}
          allStudentsCompleted={true}
          isFocusedMode={false}
        />
      );
      expect(htmlGroupDone).toContain(
        'title="Recommencer et réinitialiser la liste des élèves"'
      );
      if (!startsLoading) {
        expect(htmlGroupDone).not.toMatch(disabledRestartPattern);
      }

      // 4. Mode Focus en cours : bouton Recommencer verrouillé tant que non terminé
      const htmlFocus = renderToStaticMarkup(
        <Component
          student={dummyStudent}
          content={{}}
          onComplete={() => {}}
          isFocusedMode={true}
        />
      );
      expect(htmlFocus).toMatch(disabledRestartPattern);
    });
  }
});
