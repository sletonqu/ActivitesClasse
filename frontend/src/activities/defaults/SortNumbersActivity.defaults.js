export const defaultSortNumbersActivityContent = {
  title: "Classe les nombres dans le bon ordre",
  instruction:
    "Fais glisser chaque nombre dans la bonne case pour reconstituer une suite dans l'ordre demandé.",
  defaultLevel: "level1",
  levels: {
    level1: { label: "Niveau 1", count: 4, min: 1, max: 99, order: "asc" },
    level2: { label: "Niveau 2", count: 4, min: 10, max: 199, order: "asc" },
    level3: { label: "Niveau 3", count: 4, min: 50, max: 999, order: "asc" },
  },
};
