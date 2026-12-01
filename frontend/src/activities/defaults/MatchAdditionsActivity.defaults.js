export const defaultMatchAdditionsActivityContent = {
  title: "Associe chaque opération à son bon résultat",
  instruction:
    "Fais glisser chaque vignette-réponse vers la bonne opération, puis valide pour vérifier tes réponses.",
  defaultLevel: "level2",
  levels: {
    level1: {
      label: "Niveau 1",
      count: 3,
      min: 1,
      max: 20,
      step: 1,
      mode: "addition",
    },
    level2: {
      label: "Niveau 2",
      count: 3,
      min: 10,
      max: 99,
      step: 1,
      mode: "addition",
    },
    level3: {
      label: "Niveau 3",
      count: 3,
      min: 10,
      max: 599,
      step: 1,
      mode: "addition",
    },
    level4: {
      label: "Niveau 4",
      count: 3,
      min: 10,
      max: 599,
      step: 1,
      mode: "addition",
      fake: true,
    },
  },
};
