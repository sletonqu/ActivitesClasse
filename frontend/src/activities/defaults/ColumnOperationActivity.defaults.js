export const defaultColumnOperationActivityContent = {
  title: "Addition posée avec retenues",
  operation: "addition",
  instruction:
    "Pose l'addition en colonne, complète les retenues si besoin, puis écris le résultat.",
  defaultLevel: "level1",
  levels: {
    level1: {
      label: "Niveau 1",
      min: 10,
      max: 50,
      step: 1,
      prefilled: true,
      requireCarry: true,
    },
    level2: {
      label: "Niveau 2",
      min: 10,
      max: 99,
      step: 1,
      prefilled: true,
      requireCarry: true,
    },
    level3: {
      label: "Niveau 3",
      min: 10,
      max: 99,
      step: 1,
      prefilled: false,
      requireCarry: true,
    },
    level4: {
      label: "Niveau 4",
      min: 100,
      max: 999,
      step: 1,
      prefilled: false,
      requireCarry: true,
    },
  },
};
