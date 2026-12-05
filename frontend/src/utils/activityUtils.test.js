import { describe, expect, it } from "vitest";
import {
  buildConfiguredLevels,
  getConfiguredLevelKeys,
  normalizeMinMaxRange,
  shuffleArray,
} from "./activityUtils";

describe("activityUtils - Utilitaires factorisés des activités", () => {
  it("shuffleArray retourne une copie mélangée sans muter le tableau d'origine", () => {
    const original = [1, 2, 3, 4, 5];
    const shuffled = shuffleArray(original);
    expect(shuffled).not.toBe(original);
    expect(original).toEqual([1, 2, 3, 4, 5]);
    expect([...shuffled].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
    expect(shuffleArray(null)).toEqual([]);
  });

  it("normalizeMinMaxRange valide, applique le fallback et inverse min/max si inversés", () => {
    expect(normalizeMinMaxRange({ min: 50, max: 10 }, { min: 1, max: 99 })).toEqual({
      min: 10,
      max: 50,
    });
    expect(normalizeMinMaxRange({}, { min: 5, max: 20 })).toEqual({
      min: 5,
      max: 20,
    });
    expect(normalizeMinMaxRange({ min: "abc" }, {})).toEqual({
      min: 1,
      max: 99,
    });
  });

  it("getConfiguredLevelKeys filtre les clés définies et retombe sur allowedLevelKeys si vide", () => {
    expect(
      getConfiguredLevelKeys({ level2: { label: "CE2" } }, ["level1", "level2"])
    ).toEqual(["level2"]);
    expect(getConfiguredLevelKeys({}, ["level1", "level2"])).toEqual(["level1", "level2"]);
    expect(getConfiguredLevelKeys(null, ["level1", "level2"])).toEqual(["level1", "level2"]);
  });

  it("buildConfiguredLevels normalise chaque niveau par rapport aux valeurs par défaut", () => {
    const defaults = {
      level1: { label: "N1", min: 1, max: 10 },
      level2: { label: "N2", min: 10, max: 100 },
    };

    const result = buildConfiguredLevels(
      { level1: { min: 2, max: 8 } },
      defaults,
      (rule, fallback) => ({
        label: rule?.label || fallback.label,
        ...normalizeMinMaxRange(rule, fallback),
      })
    );

    expect(result).toEqual({
      level1: { label: "N1", min: 2, max: 8 },
      level2: { label: "N2", min: 10, max: 100 },
    });
  });
});
