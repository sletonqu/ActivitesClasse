export const defaultVerbEndingCompletionActivityContent = {
  title: "Terminaison des verbes",
  instruction: "Sélectionne la terminaison correcte pour compléter le verbe dans la phrase.",
  infinitiveEnding: "",
  tense: "",
  strict: false,
  defaultLevel: "level1",
  levels: {
    level1: {
      label: "Niveau 1",
      sentenceCount: 4,
      conjugatedEndings: ["es", "ent"],
    },
    level2: {
      label: "Niveau 2",
      sentenceCount: 6,
      conjugatedEndings: ["e", "es", "ent"],
    },
    level3: {
      label: "Niveau 3",
      sentenceCount: 8,
      conjugatedEndings: ["e", "es", "ez", "ent"],
    },
  },
};
