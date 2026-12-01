export const defaultCountPencilsByTensActivityContent = {
  "title": "Compte les crayons par dizaines et centaines",
  "instruction": "Observe les crayons, regroupe-les si besoin, puis écris le nombre de centaines, dizaines, unités et le total.",
  "defaultLevel": "level1",
  "inputType": "NumberPad", // "NumberPad" or "OCR" or "MyScript"
  "levels": {
    "level1": {
      "label": "Niveau 1",
      "exerciseCount": 2,
      "minCartons": 0,
      "maxCartons": 0,
      "minPouches": 1,
      "maxPouches": 9,
      "minUnits": 0,
      "maxUnits": 9
    },
    "level2": {
      "label": "Niveau 2",
      "exerciseCount": 2,
      "minCartons": 1,
      "maxCartons": 2,
      "minPouches": 1,
      "maxPouches": 9,
      "minUnits": 0,
      "maxUnits": 9
    },
    "level3": {
      "label": "Niveau 3",
      "exerciseCount": 2,
      "minCartons": 1,
      "maxCartons": 4,
      "minPouches": 0,
      "maxPouches": 16,
      "minUnits": 0,
      "maxUnits": 16
    },
  },
};
