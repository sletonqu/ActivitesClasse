export const defaultFindVerbAndInfinitiveActivityContent = {
  title: "Trouver le verbe et son infinitif",
  instruction: "Trouve le ou les verbes dans chaque phrase et écris leur infinitif.",
  sentenceCount: 10,
  defaultLevel: "level1",
  levels: {
    level1: {
      label: "Niveau 1",
      sentenceCount: 10,
      verbCount: "single",
      askInfinitive: false,
      instruction: "Clique sur le verbe dans chaque phrase pour le sélectionner, puis valide.",
    },
    level2: {
      label: "Niveau 2",
      sentenceCount: 10,
      verbCount: "single",
      askInfinitive: true,
      instruction: "Clique sur le verbe et écris son infinitif dans la case sous le mot, puis valide.",
    },
    level3: {
      label: "Niveau 3",
      sentenceCount: 10,
      verbCount: "multiple",
      minMultiVerbsRatio: 0.2,
      askInfinitive: true,
      instruction: "Trouve le ou les verbes de chaque phrase et écris leur infinitif dans chaque case, puis valide.",
    },
  },
};
