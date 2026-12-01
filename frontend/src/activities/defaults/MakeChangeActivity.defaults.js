export const defaultMakeChangeActivityContent = {
  title: "Le Jeu de la Monnaie",
  instruction:
    "Utilise les pièces et les billets pour préparer la somme exacte demandée. Touche une pièce ou un billet pour l'ajouter, et touche-le à nouveau dans la zone de dépôt pour le retirer.",
  mode: "deposer",
  defaultLevel: "level1",
  levels: {
    level1: { label: "Niveau 1", min: 1, max: 10, useCents: false, centsStep: 1 },
    level2: { label: "Niveau 2", min: 11, max: 40, useCents: true, centsStep: 5 },
    level3: { label: "Niveau 3", min: 41, max: 100, useCents: true, centsStep: 1 },
  },
};
