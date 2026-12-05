import { describe, expect, it } from "vitest";
import { buildResultsEndpoint } from "./dataLoaders";

describe("dataLoaders - buildResultsEndpoint", () => {
  it("retourne /results sans query string quand aucun filtre n'est fourni", () => {
    expect(buildResultsEndpoint()).toBe("/results");
    expect(buildResultsEndpoint({})).toBe("/results");
    expect(buildResultsEndpoint({ classId: "", studentId: null })).toBe("/results");
  });

  it("sérialise les filtres renseignés et includeGameState", () => {
    expect(buildResultsEndpoint({ classId: 4, includeGameState: false })).toBe(
      "/results?classId=4&includeGameState=false"
    );

    expect(
      buildResultsEndpoint({
        classId: "2",
        studentId: "15",
        activityId: "7",
        groupId: "3",
        includeGameState: true,
      })
    ).toBe("/results?classId=2&studentId=15&activityId=7&groupId=3&includeGameState=true");
  });
});
