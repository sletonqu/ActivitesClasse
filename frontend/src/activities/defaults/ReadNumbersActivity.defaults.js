export const defaultReadNumbersActivityContent = {
  title: "Lecture de nombres",
  instruction: "",
  defaultLevel: "level1",
  levels: {
    level1: { label: "Niveau 1", min: 1, max: 99 },
    level2: { label: "Niveau 2", min: 100, max: 999 },
    level3: { label: "Niveau 3", min: 1000, max: 9999 },
    level4: { label: "Niveau 4", min: 10000, max: 99999 },
  },
  numbersByLevel: {
    level1: [],
    level2: [],
    level3: [],
    level4: [],
  },
};
