import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { describe, expect, it } from "vitest";
import {
  ACTIVITY_REGISTRY,
  DEFAULT_FALLBACK_ACTIVITY_ID,
  getActivityRegistryAliases,
} from "./registry";
import {
  ACTIVITY_FILES,
  getDefaultActivityContentText,
} from "../utils/activityManagement";
import {
  FIXED_DISCIPLINES,
  KNOWN_ACTIVITY_DISCIPLINES,
} from "../utils/activityDiscipline";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultsDir = path.join(__dirname, "defaults");

describe("Registre unifié des activités (registry.js)", () => {
  it("couvre exactement tous les composants *Activity.jsx du dossier activities sans doublon", () => {
    const diskActivityIds = fs
      .readdirSync(__dirname)
      .filter((file) => file.endsWith("Activity.jsx"))
      .map((file) => file.replace(/\.jsx$/, ""))
      .sort();

    const registryIds = ACTIVITY_REGISTRY.map((entry) => entry.id);
    expect(new Set(registryIds).size).toBe(registryIds.length);
    expect([...registryIds].sort()).toEqual(diskActivityIds);
  });

  it("dispose d'un fichier *.defaults.js dédié et purement déclaratif pour chaque activité", () => {
    const diskDefaults = fs
      .readdirSync(defaultsDir)
      .filter((file) => file.endsWith("Activity.defaults.js"))
      .sort();

    const expectedDefaults = ACTIVITY_REGISTRY.map(
      (entry) => `${entry.id}.defaults.js`
    ).sort();

    expect(diskDefaults).toEqual(expectedDefaults);

    for (const file of diskDefaults) {
      const content = fs.readFileSync(path.join(defaultsDir, file), "utf8");
      expect(content).not.toMatch(/^\s*import\s+/m);
      expect(content).not.toContain("fabric");
    }
  });

  it("garantit la validité de chaque entrée (jsFile, discipline, defaultContent JSON, loader, alias)", () => {
    const fallbackEntry = ACTIVITY_REGISTRY.find(
      (entry) => entry.id === DEFAULT_FALLBACK_ACTIVITY_ID
    );
    expect(fallbackEntry).toBeDefined();

    for (const entry of ACTIVITY_REGISTRY) {
      expect(entry.jsFile).toBe(`src/activities/${entry.id}.js`);
      expect(FIXED_DISCIPLINES).toContain(entry.discipline);
      expect(entry.defaultContent).toBeTypeOf("object");
      expect(entry.defaultContent).not.toBeNull();
      expect(() => JSON.stringify(entry.defaultContent)).not.toThrow();
      expect(entry.loader).toBeTypeOf("function");

      const aliases = getActivityRegistryAliases(entry);
      expect(aliases).toEqual([
        `src/activities/${entry.id}.js`,
        entry.id,
        `${entry.id}.js`,
      ]);
    }
  });

  it("synchronise activityManagement et activityDiscipline depuis le registre unique", () => {
    expect(ACTIVITY_FILES).toEqual(ACTIVITY_REGISTRY.map((e) => e.jsFile));

    for (const entry of ACTIVITY_REGISTRY) {
      expect(KNOWN_ACTIVITY_DISCIPLINES[entry.id]).toBe(entry.discipline);
      const serialized = getDefaultActivityContentText(entry.jsFile);
      expect(JSON.parse(serialized)).toEqual(entry.defaultContent);
    }
  });

  it("ne contient aucun import statique de composant d'activité afin de préserver le code-splitting", () => {
    const registrySource = fs.readFileSync(
      path.join(__dirname, "registry.js"),
      "utf8"
    );
    const managementSource = fs.readFileSync(
      path.resolve(__dirname, "../utils/activityManagement.js"),
      "utf8"
    );

    const staticActivityImportPattern =
      /^\s*import\s+[\s\S]*?from\s+["'](?:\.\/|\.\.\/activities\/)[A-Za-z0-9]+Activity(?:\.jsx?)?["']/m;

    expect(registrySource).not.toMatch(staticActivityImportPattern);
    expect(managementSource).not.toMatch(staticActivityImportPattern);
  });
});
