import { defaultVocabularyLearningActivityContent } from "./defaults/VocabularyLearningActivity.defaults";
import { defaultFindVerbAndInfinitiveActivityContent } from "./defaults/FindVerbAndInfinitiveActivity.defaults";
import { defaultWriteFractionsActivityContent } from "./defaults/WriteFractionsActivity.defaults";
import { defaultBaseTenBlocksActivityContent } from "./defaults/BaseTenBlocksActivity.defaults";
import { defaultSortNumbersActivityContent } from "./defaults/SortNumbersActivity.defaults";
import { defaultMatchAdditionsActivityContent } from "./defaults/MatchAdditionsActivity.defaults";
import { defaultCountPencilsByTensActivityContent } from "./defaults/CountPencilsByTensActivity.defaults";
import { defaultCompareNumbersActivityContent } from "./defaults/CompareNumbersActivity.defaults";
import { defaultFractionsVisualSelectionActivityContent } from "./defaults/FractionsVisualSelectionActivity.defaults";
import { defaultInteractiveWhiteboardActivityContent } from "./defaults/InteractiveWhiteboardActivity.defaults";
import { defaultWordClassificationActivityContent } from "./defaults/WordClassificationActivity.defaults";
import { defaultSentenceWordClassificationActivityContent } from "./defaults/SentenceWordClassificationActivity.defaults";
import { defaultReadNumbersActivityContent } from "./defaults/ReadNumbersActivity.defaults";
import { defaultMakeChangeActivityContent } from "./defaults/MakeChangeActivity.defaults";
import { defaultAlphabeticalSortActivityContent } from "./defaults/AlphabeticalSortActivity.defaults";
import { defaultClassSoundMeterActivityContent } from "./defaults/ClassSoundMeterActivity.defaults";
import { defaultCodeJuniorActivityContent } from "./defaults/CodeJuniorActivity.defaults";
import { defaultVerbEndingCompletionActivityContent } from "./defaults/VerbEndingCompletionActivity.defaults";
import { defaultEvenOddClassificationActivityContent } from "./defaults/EvenOddClassificationActivity.defaults";
import { defaultHomophonesActivityContent } from "./defaults/HomophonesActivity.defaults";
import { defaultNumberLineActivityContent } from "./defaults/NumberLineActivity.defaults";
import { defaultColumnOperationActivityContent } from "./defaults/ColumnOperationActivity.defaults";
import { defaultVerbConjugationActivityContent } from "./defaults/VerbConjugationActivity.defaults";

/**
 * Registre unique des activités interactives.
 * Source de vérité partagée par :
 * - ActivityContainer (chargement lazy des composants React)
 * - activityManagement (liste des fichiers et configurations JSON par défaut)
 * - activityDiscipline (discipline par défaut de chaque activité)
 *
 * IMPORTANT : ne jamais importer statiquement de composants `.jsx` ici afin de
 * préserver le code-splitting réel sur `/teacher`, `/admin` et `/`.
 */
export const DEFAULT_FALLBACK_ACTIVITY_ID = "SortNumbersActivity";

export const ACTIVITY_REGISTRY = [
  {
    id: "VocabularyLearningActivity",
    jsFile: "src/activities/VocabularyLearningActivity.js",
    discipline: "Français",
    defaultContent: defaultVocabularyLearningActivityContent,
    loader: () => import("./VocabularyLearningActivity"),
  },
  {
    id: "FindVerbAndInfinitiveActivity",
    jsFile: "src/activities/FindVerbAndInfinitiveActivity.js",
    discipline: "Français",
    defaultContent: defaultFindVerbAndInfinitiveActivityContent,
    loader: () => import("./FindVerbAndInfinitiveActivity"),
  },
  {
    id: "WriteFractionsActivity",
    jsFile: "src/activities/WriteFractionsActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultWriteFractionsActivityContent,
    loader: () => import("./WriteFractionsActivity"),
  },
  {
    id: "BaseTenBlocksActivity",
    jsFile: "src/activities/BaseTenBlocksActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultBaseTenBlocksActivityContent,
    loader: () => import("./BaseTenBlocksActivity"),
  },
  {
    id: "SortNumbersActivity",
    jsFile: "src/activities/SortNumbersActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultSortNumbersActivityContent,
    loader: () => import("./SortNumbersActivity"),
  },
  {
    id: "MatchAdditionsActivity",
    jsFile: "src/activities/MatchAdditionsActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultMatchAdditionsActivityContent,
    loader: () => import("./MatchAdditionsActivity"),
  },
  {
    id: "CountPencilsByTensActivity",
    jsFile: "src/activities/CountPencilsByTensActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultCountPencilsByTensActivityContent,
    loader: () => import("./CountPencilsByTensActivity"),
  },
  {
    id: "CompareNumbersActivity",
    jsFile: "src/activities/CompareNumbersActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultCompareNumbersActivityContent,
    loader: () => import("./CompareNumbersActivity"),
  },
  {
    id: "FractionsVisualSelectionActivity",
    jsFile: "src/activities/FractionsVisualSelectionActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultFractionsVisualSelectionActivityContent,
    loader: () => import("./FractionsVisualSelectionActivity"),
  },
  {
    id: "InteractiveWhiteboardActivity",
    jsFile: "src/activities/InteractiveWhiteboardActivity.js",
    discipline: "Outils",
    defaultContent: defaultInteractiveWhiteboardActivityContent,
    loader: () => import("./InteractiveWhiteboardActivity"),
  },
  {
    id: "WordClassificationActivity",
    jsFile: "src/activities/WordClassificationActivity.js",
    discipline: "Français",
    defaultContent: defaultWordClassificationActivityContent,
    loader: () => import("./WordClassificationActivity"),
  },
  {
    id: "SentenceWordClassificationActivity",
    jsFile: "src/activities/SentenceWordClassificationActivity.js",
    discipline: "Français",
    defaultContent: defaultSentenceWordClassificationActivityContent,
    loader: () => import("./SentenceWordClassificationActivity"),
  },
  {
    id: "ReadNumbersActivity",
    jsFile: "src/activities/ReadNumbersActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultReadNumbersActivityContent,
    loader: () => import("./ReadNumbersActivity"),
  },
  {
    id: "MakeChangeActivity",
    jsFile: "src/activities/MakeChangeActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultMakeChangeActivityContent,
    loader: () => import("./MakeChangeActivity"),
  },
  {
    id: "AlphabeticalSortActivity",
    jsFile: "src/activities/AlphabeticalSortActivity.js",
    discipline: "Français",
    defaultContent: defaultAlphabeticalSortActivityContent,
    loader: () => import("./AlphabeticalSortActivity"),
  },
  {
    id: "ClassSoundMeterActivity",
    jsFile: "src/activities/ClassSoundMeterActivity.js",
    discipline: "Outils",
    defaultContent: defaultClassSoundMeterActivityContent,
    loader: () => import("./ClassSoundMeterActivity"),
  },
  {
    id: "CodeJuniorActivity",
    jsFile: "src/activities/CodeJuniorActivity.js",
    discipline: "Outils",
    defaultContent: defaultCodeJuniorActivityContent,
    loader: () => import("./CodeJuniorActivity"),
  },
  {
    id: "VerbEndingCompletionActivity",
    jsFile: "src/activities/VerbEndingCompletionActivity.js",
    discipline: "Français",
    defaultContent: defaultVerbEndingCompletionActivityContent,
    loader: () => import("./VerbEndingCompletionActivity"),
  },
  {
    id: "EvenOddClassificationActivity",
    jsFile: "src/activities/EvenOddClassificationActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultEvenOddClassificationActivityContent,
    loader: () => import("./EvenOddClassificationActivity"),
  },
  {
    id: "HomophonesActivity",
    jsFile: "src/activities/HomophonesActivity.js",
    discipline: "Français",
    defaultContent: defaultHomophonesActivityContent,
    loader: () => import("./HomophonesActivity"),
  },
  {
    id: "NumberLineActivity",
    jsFile: "src/activities/NumberLineActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultNumberLineActivityContent,
    loader: () => import("./NumberLineActivity"),
  },
  {
    id: "ColumnOperationActivity",
    jsFile: "src/activities/ColumnOperationActivity.js",
    discipline: "Mathématiques",
    defaultContent: defaultColumnOperationActivityContent,
    loader: () => import("./ColumnOperationActivity"),
  },
  {
    id: "VerbConjugationActivity",
    jsFile: "src/activities/VerbConjugationActivity.js",
    discipline: "Français",
    defaultContent: defaultVerbConjugationActivityContent,
    loader: () => import("./VerbConjugationActivity"),
  },
];

export const getActivityRegistryAliases = (entry) => [
  entry.jsFile,
  entry.id,
  `${entry.id}.js`,
];
