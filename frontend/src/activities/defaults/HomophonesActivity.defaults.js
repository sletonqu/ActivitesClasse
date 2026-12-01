export const defaultHomophonesActivityContent = {
  title: "Homophones",
  instruction: "Sélectionne le mot correct pour compléter la phrase.",
  strict: false,
  defaultLevel: "level1",
  levels: {
    level1: {
      label: "es / est / et",
      sentenceCount: 10,
      sounds: ["es", "est", "et"],
    },
    level2: {
      label: "à / a / as",
      sentenceCount: 10,
      sounds: ["à", "a", "as"],
    },
    level3: {
      label: "on / ont",
      sentenceCount: 10,
      sounds: ["on", "ont"],
    },
  },
};
