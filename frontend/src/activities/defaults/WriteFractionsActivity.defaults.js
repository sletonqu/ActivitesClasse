export const defaultWriteFractionsActivityContent = {
  title: "Écris les fractions",
  instruction:
    "Écris la fraction qui correspond à chaque dessin (le nombre de parts coloriées en haut, le nombre total de parts en bas).",
  skill: "Écrire une fraction et identifier le numérateur et le dénominateur",
  defaultLevel: "level2",
  levels: {
    level1: {
      label: "Niveau 1",
      skill: "Identifier le numérateur d'une fraction",
      cardCount: 6,
      prefillDenominator: true,
      fractions: [
        { numerator: 1, denominator: 2, color: "#0ea5e9" },
        { numerator: 2, denominator: 3, color: "#8b5cf6" },
        { numerator: 3, denominator: 4, color: "#22c55e" },
        { numerator: 2, denominator: 5, color: "#f97316" },
        { numerator: 4, denominator: 6, color: "#ec4899" },
        { numerator: 1, denominator: 4, color: "#ef4444" },
      ],
    },
    level2: {
      label: "Niveau 2",
      skill: "Écrire une fraction (numérateur et dénominateur)",
      cardCount: 9,
      prefillDenominator: false,
      fractions: [
        { numerator: 4, denominator: 5, color: "#8b5cf6" }, // Violet (comme l'exemple 1)
        { numerator: 3, denominator: 6, color: "#f97316" }, // Orange
        { numerator: 2, denominator: 6, color: "#ec4899" }, // Rose
        { numerator: 3, denominator: 6, color: "#22c55e" }, // Vert
        { numerator: 2, denominator: 3, color: "#0ea5e9" }, // Bleu ciel
        { numerator: 6, denominator: 10, color: "#be185d" }, // Fuchsia foncé
        { numerator: 2, denominator: 4, color: "#ef4444" }, // Rouge
        { numerator: 2, denominator: 8, color: "#eab308" }, // Jaune
        { numerator: 1, denominator: 6, color: "#b45309" }, // Marron
      ],
    },
    level3: {
      label: "Niveau 3",
      skill: "Identifier et écrire des fractions variées",
      cardCount: 9,
      prefillDenominator: false,
      minDenominator: 3,
      maxDenominator: 12,
      fractions: [],
    },
  },
};
