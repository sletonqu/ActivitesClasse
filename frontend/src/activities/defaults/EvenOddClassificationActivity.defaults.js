export const defaultEvenOddClassificationActivityContent = {
  title: "Tri de nombres pairs ou impairs",
  instruction:
    "Fais glisser chaque nombre dans la bonne colonne (Pair ou Impair). Tu peux aussi cliquer sur un nombre puis sur sa catégorie.",
  defaultLevel: "level1",
  levels: {
    level1: {
      label: "Niveau 1",
      totalNumbers: 10,
      numbersPerRound: 1,
      min: 0,
      max: 20,
      classifications: ["Pair", "Impair"],
    },
    level2: {
      label: "Niveau 2",
      totalNumbers: 12,
      numbersPerRound: 2,
      min: 20,
      max: 99,
      classifications: ["Pair", "Impair"],
    },
    level3: {
      label: "Niveau 3",
      totalNumbers: 15,
      numbersPerRound: 4,
      min: 100,
      max: 999,
      classifications: ["Pair", "Impair"],
    },
  },
};
