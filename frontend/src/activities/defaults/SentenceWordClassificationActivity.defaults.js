export const defaultSentenceWordClassificationActivityContent = {
  title: "Classification des mots d'une phrase",
  instruction:
    "Lis chaque phrase puis classe les mots demandés dans la bonne catégorie grammaticale.",
  defaultLevel: "level1",
  levels: {
    level1: {
      label: "Niveau 1",
      sentenceCount: 1,
      sourceLevel: "CE1",
      sourceTheme: "",
      requiredNatures: ["nom", "verbe"],
    },
    level2: {
      label: "Niveau 2",
      sentenceCount: 2,
      sourceLevel: "CE1",
      sourceTheme: "",
      requiredNatures: ["nom", "verbe", "determinant"],
    },
    level3: {
      label: "Niveau 3",
      sentenceCount: 3,
      sourceLevel: "CE1",
      sourceTheme: "",
      requiredNatures: ["nom", "verbe", "pronom", "adjectif"],
    },
  },
};
