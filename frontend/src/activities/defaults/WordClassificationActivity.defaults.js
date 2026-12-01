export const defaultWordClassificationActivityContent = {
  title: "Classe les mots dans la bonne catégorie",
  instruction:
    "Fais glisser chaque mot dans la bonne catégorie. Tu peux aussi cliquer sur un mot puis sur sa catégorie.",
  defaultLevel: "level1",
  levels: {
    level1: {
      label: "Niveau 1",
      totalWords: 10,
      wordsPerRound: 3,
      maxWordLevel: 2,
      classifications: ["nom", "verbe"],
    },
    level2: {
      label: "Niveau 2",
      totalWords: 12,
      wordsPerRound: 3,
      maxWordLevel: 4,
      classifications: ["nom", "adjectif"],
    },
    level3: {
      label: "Niveau 3",
      totalWords: 15,
      wordsPerRound: 4,
      maxWordLevel: 6,
      classifications: ["nom", "adjectif", "pronom"],
    },
  },
};
