import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import SortNumbersActivity from "./SortNumbersActivity";
import CompareNumbersActivity from "./CompareNumbersActivity";
import EvenOddClassificationActivity from "./EvenOddClassificationActivity";
import NumberLineActivity from "./NumberLineActivity";
import MatchAdditionsActivity from "./MatchAdditionsActivity";
import CountPencilsByTensActivity from "./CountPencilsByTensActivity";
import MakeChangeActivity from "./MakeChangeActivity";
import WriteFractionsActivity from "./WriteFractionsActivity";
import FractionsVisualSelectionActivity from "./FractionsVisualSelectionActivity";
import ColumnOperationActivity from "./ColumnOperationActivity";
import BaseTenBlocksActivity from "./BaseTenBlocksActivity";

const MATH_ACTIVITIES = [
  {
    name: "SortNumbersActivity",
    Component: SortNumbersActivity,
    heroId: "sort-numbers-hero",
    statusId: "sort-numbers-status",
    actionsId: "sort-numbers-actions",
    restartId: "sort-numbers-restart-button",
  },
  {
    name: "CompareNumbersActivity",
    Component: CompareNumbersActivity,
    heroId: "compare-numbers-hero",
    statusId: "compare-numbers-status",
    actionsId: "compare-numbers-actions",
    restartId: "compare-numbers-restart-button",
  },
  {
    name: "EvenOddClassificationActivity",
    Component: EvenOddClassificationActivity,
    heroId: "even-odd-hero",
    statusId: "even-odd-status",
    actionsId: "even-odd-actions",
    restartId: "even-odd-restart-button",
  },
  {
    name: "NumberLineActivity",
    Component: NumberLineActivity,
    heroId: "number-line-hero",
    statusId: "number-line-status",
    actionsId: "number-line-actions",
    restartId: "number-line-restart-button",
  },
  {
    name: "MatchAdditionsActivity",
    Component: MatchAdditionsActivity,
    heroId: "match-additions-hero",
    statusId: "match-additions-status",
    actionsId: "match-additions-actions",
    restartId: "match-additions-restart-button",
  },
  {
    name: "CountPencilsByTensActivity",
    Component: CountPencilsByTensActivity,
    heroId: "count-pencils-by-tens-hero",
    statusId: "count-pencils-by-tens-status",
    actionsId: "count-pencils-by-tens-actions",
    restartId: "count-pencils-by-tens-restart-button",
  },
  {
    name: "MakeChangeActivity",
    Component: MakeChangeActivity,
    heroId: "make-change-hero",
    statusId: "make-change-status",
    actionsId: "make-change-actions",
    restartId: "make-change-restart",
  },
  {
    name: "WriteFractionsActivity",
    Component: WriteFractionsActivity,
    heroId: "write-fractions-hero",
    statusId: "write-fractions-status",
    actionsId: "write-fractions-actions",
    restartId: "write-fractions-restart-button",
  },
  {
    name: "FractionsVisualSelectionActivity",
    Component: FractionsVisualSelectionActivity,
    heroId: "fractions-selection-hero",
    statusId: "fractions-selection-status",
    actionsId: "fractions-selection-actions",
    restartId: "fractions-selection-restart-button",
  },
  {
    name: "ColumnOperationActivity",
    Component: ColumnOperationActivity,
    heroId: "column-addition-hero",
    statusId: "column-addition-status",
    actionsId: "column-addition-actions",
    restartId: "column-addition-restart-button",
  },
  {
    name: "BaseTenBlocksActivity",
    Component: BaseTenBlocksActivity,
    heroId: "base-ten-blocks-hero",
    statusId: "base-ten-blocks-status",
    actionsId: "base-ten-blocks-actions",
    restartId: "base-ten-blocks-restart-button",
  },
];

const dummyStudent = { id: 1, firstname: "Alice", name: "Dupont" };

describe("Contrat unifié des 11 activités Mathématiques (structure + 3 modes)", () => {
  for (const { name, Component, heroId, statusId, actionsId, restartId } of MATH_ACTIVITIES) {
    it(`${name} respecte la structure Hero/Status/Actions et les règles des 3 modes`, () => {
      const disabledRestartPattern = new RegExp(`id="${restartId}"[^>]*\\sdisabled(?:=|[\\s>])`);

      // 1. Mode Démo : structure complète + bouton Recommencer actif (sauf loading initial éventuel)
      const htmlDemo = renderToStaticMarkup(
        <Component student={null} content={{}} onComplete={() => {}} />
      );
      expect(htmlDemo).toContain(`id="${heroId}"`);
      expect(htmlDemo).toContain(`id="${statusId}"`);
      expect(htmlDemo).toContain(`id="${actionsId}"`);
      expect(htmlDemo).toContain(`id="${restartId}"`);
      if (name !== "EvenOddClassificationActivity") {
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

      // 3. Mode Élève Groupe (tous terminés) : bouton Recommencer actif + bon tooltip
      if (name !== "EvenOddClassificationActivity") {
        const htmlGroupDone = renderToStaticMarkup(
          <Component
            student={dummyStudent}
            content={{}}
            onComplete={() => {}}
            allStudentsCompleted={true}
            isFocusedMode={false}
          />
        );
        expect(htmlGroupDone).not.toMatch(disabledRestartPattern);
        expect(htmlGroupDone).toContain(
          'title="Recommencer et réinitialiser la liste des élèves"'
        );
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
