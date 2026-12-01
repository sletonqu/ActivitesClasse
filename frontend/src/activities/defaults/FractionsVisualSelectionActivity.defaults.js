export const defaultFractionsVisualSelectionActivityContent = {
  title: "Reconnais la bonne fraction",
  instruction:
    "Observe la figure colorée à gauche puis clique sur la fraction qui lui correspond.",
  defaultLevel: "level1",
  levels: {
    level1: {
      label: "Niveau 1",
      answerCount: 3,
      fractions: [
        { numerator: 1, denominator: 2 },
        { numerator: 1, denominator: 3 },
        { numerator: 1, denominator: 4 },
      ],
      visualTypes: ["circle", "bar", "square"],
    },
    level2: {
      label: "Niveau 2",
      answerCount: 6,
      fractions: [
        { numerator: 1, denominator: 2 },
        { numerator: 1, denominator: 3 },
        { numerator: 1, denominator: 4 },
        { numerator: 1, denominator: 5 },
        { numerator: 1, denominator: 6 },
        { numerator: 1, denominator: 7 },
        { numerator: 1, denominator: 8 },
        { numerator: 1, denominator: 9 },
      ],
      visualTypes: ["circle", "bar", "square"],
    },
    level3: {
      label: "Niveau 3",
      answerCount: 6,
      minDenominator: 2,
      maxDenominator: 10,
      maxNumerator: 9,
      visualTypes: ["circle", "bar", "square"],
    },
  },
};
