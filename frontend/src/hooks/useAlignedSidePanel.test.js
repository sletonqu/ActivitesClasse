import { describe, expect, it } from "vitest";
import {
  ALIGNED_SIDE_PANEL_CLASSES,
  computeAlignedSidePanelOffsetTop,
} from "./useAlignedSidePanel";

describe("useAlignedSidePanel", () => {
  it("expose les classes responsive pour l'alignement latéral uniquement sur écran large", () => {
    expect(ALIGNED_SIDE_PANEL_CLASSES).toContain("lg:self-start");
    expect(ALIGNED_SIDE_PANEL_CLASSES).toContain("lg:mt-[var(--aligned-panel-offset,0px)]");
  });

  it("calcule le décalage vertical face à l'élément sélectionné en tenant compte du titre", () => {
    expect(
      computeAlignedSidePanelOffsetTop({
        itemTop: 900,
        listTop: 100,
        listHeight: 1800,
        panelHeight: 600,
        titleOffset: 24,
      })
    ).toBe(776);
  });

  it("plafonne le décalage en bas de liste pour ne pas dépasser la hauteur de la liste", () => {
    expect(
      computeAlignedSidePanelOffsetTop({
        itemTop: 1820,
        listTop: 100,
        listHeight: 1800,
        panelHeight: 600,
        titleOffset: 24,
      })
    ).toBe(1200);
  });

  it("retourne 0 lorsque la liste est plus courte que le panneau latéral ou en haut de liste", () => {
    expect(
      computeAlignedSidePanelOffsetTop({
        itemTop: 220,
        listTop: 100,
        listHeight: 400,
        panelHeight: 600,
        titleOffset: 24,
      })
    ).toBe(0);

    expect(
      computeAlignedSidePanelOffsetTop({
        itemTop: 110,
        listTop: 100,
        listHeight: 1800,
        panelHeight: 600,
        titleOffset: 24,
      })
    ).toBe(0);
  });
});
