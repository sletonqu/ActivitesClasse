export const defaultAlphabeticalSortActivityContent = {
  title: "Classe les mots dans l'ordre alphabétique",
  instruction:
    "Fais glisser chaque étiquette dans la bonne case numérotée pour ranger les mots de A à Z.",
  defaultLevel: "level1",
  levels: {
    level1: {
      label: "Niveau 1",
      description: "Première lettre différente",
      wordCount: 4,
    },
    level2: {
      label: "Niveau 2",
      description: "Même première lettre",
      wordCount: 5,
    },
    level3: {
      label: "Niveau 3",
      description: "Mêmes deux premières lettres",
      wordCount: 5,
    },
    level4: {
      label: "Niveau 4",
      description: "Mélange des niveaux",
      wordCount: 6,
    },
  },
};
