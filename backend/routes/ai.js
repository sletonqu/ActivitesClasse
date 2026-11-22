const express = require("express");
const db = require("../db");

const router = express.Router();

function allAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }

      resolve(Array.isArray(rows) ? rows : []);
    });
  });
}

function getAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
        return;
      }

      resolve(row || null);
    });
  });
}

function runAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) {
        reject(err);
        return;
      }

      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

const PROVIDERS = {
  gemini: {
    id: "gemini",
    label: "Gemini",
    apiKeyEnv: "GEMINI_API_KEY",
    modelEnv: "GEMINI_MODEL",
    defaultModel: "gemini-3.5-flash-lite",
  },
  openai: {
    id: "openai",
    label: "ChatGPT / OpenAI",
    apiKeyEnv: "OPENAI_API_KEY",
    modelEnv: "OPENAI_MODEL",
    defaultModel: "gpt-4.1-mini",
  },
  mistral: {
    id: "mistral",
    label: "MistralAI",
    apiKeyEnv: "MISTRAL_API_KEY",
    modelEnv: "MISTRAL_MODEL",
    defaultModel: "mistral-small-latest",
  },
};

const ALLOWED_LEVELS = new Set(["CE1", "CE2"]);
const VARIABLE_NATURES = [
  "déterminant",
  "determinant",
  "nom",
  "nom commun",
  "nom propre",
  "verbe",
  "adjectif",
  "adjectif qualificatif",
  "pronom",
];
const INVARIABLE_NATURES = [
  "adverbe",
  "préposition",
  "preposition",
  "conjonction",
  "interjection",
];

function normalizeText(value, fallback = "") {
  return String(value ?? fallback).trim();
}

function isLocalTokenCorrectionEnabled() {
  const rawValue = String(process.env.AI_LOCAL_TOKEN_CORRECTION || "").trim().toLowerCase();
  return rawValue === "1" || rawValue === "true" || rawValue === "yes" || rawValue === "on";
}

function createProviderError(message, providerContent = "") {
  const error = new Error(message);

  if (providerContent) {
    error.providerContent = providerContent;
  }

  return error;
}

function parseJsonSafely(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function stripCodeFences(value) {
  return String(value || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function extractFirstJsonObject(value) {
  const cleaned = stripCodeFences(value);
  const directParse = parseJsonSafely(cleaned);
  if (directParse && typeof directParse === "object") {
    return directParse;
  }

  const startIndex = cleaned.indexOf("{");
  if (startIndex === -1) {
    throw new Error("La réponse du fournisseur IA ne contient pas de JSON exploitable");
  }

  let depth = 0;
  let inString = false;
  let isEscaped = false;

  for (let index = startIndex; index < cleaned.length; index += 1) {
    const char = cleaned[index];

    if (isEscaped) {
      isEscaped = false;
      continue;
    }

    if (char === "\\") {
      isEscaped = true;
      continue;
    }

    if (char === '"') {
      inString = !inString;
      continue;
    }

    if (inString) {
      continue;
    }

    if (char === "{") {
      depth += 1;
    }

    if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        const jsonSlice = cleaned.slice(startIndex, index + 1);
        const parsed = parseJsonSafely(jsonSlice);
        if (parsed && typeof parsed === "object") {
          return parsed;
        }
      }
    }
  }

  throw new Error("Impossible de lire le JSON renvoyé par le fournisseur IA");
}

function isPunctuationToken(token) {
  return !/[\p{L}\p{N}]/u.test(token);
}

function splitFrenchElisionToken(token) {
  const cleanToken = normalizeText(token);
  const match = cleanToken.match(/^([\p{L}]+)(['’])([\p{L}].*)$/u);
  if (!match) {
    return [cleanToken];
  }

  const prefix = String(match[1] || "").toLowerCase();
  const apostrophe = match[2];
  const suffix = String(match[3] || "").trim();
  const splitPrefixes = new Set(["j", "l", "m", "t", "s", "c", "n", "d", "qu"]);

  if (!suffix || !splitPrefixes.has(prefix)) {
    return [cleanToken];
  }

  return [`${match[1]}${apostrophe}`, suffix];
}

function tokenizeSentence(sentence) {
  const tokens = String(sentence || "").match(/\p{L}+(?:['’\-]\p{L}+)*|\p{N}+|[^\s]/gu);
  if (!Array.isArray(tokens)) {
    return [];
  }

  const normalizedTokens = tokens
    .map((token) => token.trim())
    .filter(Boolean);

  // Par défaut, on garde les tokens bruts pour les tests.
  if (!isLocalTokenCorrectionEnabled()) {
    return normalizedTokens;
  }

  return normalizedTokens.flatMap((token) => splitFrenchElisionToken(token));
}

function inferElisionPrefixNature(tokenPrefix) {
  const normalizedPrefix = normalizeText(tokenPrefix).toLowerCase().replace(/['’]/g, "");

  if (!normalizedPrefix) {
    return "";
  }

  if (normalizedPrefix === "j" || normalizedPrefix === "m" || normalizedPrefix === "t" || normalizedPrefix === "s" || normalizedPrefix === "c") {
    return "pronom";
  }

  if (normalizedPrefix === "l") {
    return "déterminant";
  }

  if (normalizedPrefix === "d") {
    return "préposition";
  }

  if (normalizedPrefix === "n") {
    return "adverbe";
  }

  if (normalizedPrefix === "qu") {
    return "pronom";
  }

  return "";
}

function inferElisionSuffixNature(tokenPrefix, tokenSuffix, proposedNature) {
  const normalizedPrefix = normalizeText(tokenPrefix).toLowerCase().replace(/['’]/g, "");
  const normalizedSuffix = normalizeText(tokenSuffix).toLowerCase();
  const normalizedProposedNature = normalizeNature(proposedNature);

  if (normalizedPrefix === "j") {
    return "verbe";
  }

  if (normalizedPrefix === "l") {
    if (/\b(nom|adjectif|verbe|pronom)\b/.test(normalizedProposedNature)) {
      return proposedNature;
    }

    if (/^(a|ai|as|avait|avons|avez|ont|est|es|etait|etaient|ete)$/.test(normalizedSuffix)) {
      return "verbe";
    }
  }

  return proposedNature;
}

function expandSourceWords(sourceWords) {
  return sourceWords.flatMap((entry) => {
    const sourceEntry = entry && typeof entry === "object" ? entry : {};
    const sourceWord = normalizeText(sourceEntry.word);
    const sourceNature = normalizeText(sourceEntry.nature || sourceEntry.pos || sourceEntry.type);
    const sourceCategory = normalizeText(
      sourceEntry.category || sourceEntry.categorie || sourceEntry.classification
    );
    const parts = splitFrenchElisionToken(sourceWord);

    if (parts.length < 2) {
      return [{
        word: sourceWord,
        nature: sourceNature,
        category: sourceCategory,
      }];
    }

    const [prefixPart, suffixPart] = parts;
    const prefixNature = inferElisionPrefixNature(prefixPart);
    const suffixNature = inferElisionSuffixNature(prefixPart, suffixPart, sourceNature);

    return [
      {
        word: prefixPart,
        nature: prefixNature || sourceNature,
        category: sourceCategory || guessCategoryFromNature(prefixNature || sourceNature),
      },
      {
        word: suffixPart,
        nature: suffixNature,
        category: sourceCategory || guessCategoryFromNature(suffixNature),
      },
    ];
  });
}

function inferTokenNatureFromContext(tokens, index) {
  const token = normalizeText(tokens[index]);
  if (!token) {
    return "à préciser";
  }

  if (isPunctuationToken(token)) {
    return "ponctuation";
  }

  const directNature = inferElisionPrefixNature(token);
  if (directNature) {
    return directNature;
  }

  const previousToken = normalizeText(tokens[index - 1]);
  if (/['’]$/u.test(previousToken)) {
    const suffixNature = inferElisionSuffixNature(previousToken, token, "");
    if (suffixNature) {
      return suffixNature;
    }
  }

  return "à préciser";
}

function buildTokenizationPreview(sentence) {
  const tokens = tokenizeSentence(sentence);

  return tokens.map((token, index) => {
    const nature = inferTokenNatureFromContext(tokens, index);
    const category = nature === "ponctuation" ? "ponctuation" : guessCategoryFromNature(nature);

    return {
      position: index + 1,
      word: token,
      nature,
      category,
    };
  });
}

function normalizeNature(value) {
  return normalizeText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function resolveNatureFamily(value) {
  const normalizedNature = normalizeNature(value);

  if (!normalizedNature) {
    return "";
  }

  if (/\bpronoms?\b/.test(normalizedNature)) {
    return "pronom";
  }

  if (/\bdeterminants?\b/.test(normalizedNature)) {
    return "determinant";
  }

  if (/\badjectifs?\b/.test(normalizedNature)) {
    return "adjectif";
  }

  if (/\bverbes?\b/.test(normalizedNature)) {
    return "verbe";
  }

  if (/\bnoms?\b/.test(normalizedNature)) {
    return "nom";
  }

  return normalizedNature;
}

function guessCategoryFromNature(nature) {
  const normalizedNature = normalizeNature(nature);

  if (VARIABLE_NATURES.includes(normalizedNature)) {
    return "mot variable";
  }

  if (INVARIABLE_NATURES.includes(normalizedNature)) {
    return "mot invariable";
  }

  return "autre";
}

function normalizeGeneratedPayload(payload, context) {
  const sentence = normalizeText(payload?.sentence || payload?.phrase);
  if (!sentence) {
    throw new Error("La phrase générée est vide");
  }

  const sourceWords = Array.isArray(payload?.words)
    ? payload.words
    : Array.isArray(payload?.mots)
      ? payload.mots
      : [];

  let words = [];

  // Prioriser le résultat brut du fournisseur IA sans correction locale.
  if (sourceWords.length > 0) {
    words = sourceWords.map((entry, index) => {
      const rawPosition = Number(entry?.position);
      const position = Number.isFinite(rawPosition) && rawPosition > 0
        ? Math.round(rawPosition)
        : index + 1;

      const word = normalizeText(entry?.word || entry?.mot);
      const nature = normalizeText(entry?.nature, "à préciser");
      const category = normalizeText(entry?.category, "autre");
      const rawTemps = normalizeText(entry?.temps || entry?.tense);
      const rawInfinitif = normalizeText(entry?.infinitif || entry?.infinitive);

      const wordItem = {
        position,
        word: word || "",
        nature,
        category,
      };

      if (rawTemps) {
        wordItem.temps = rawTemps.toLowerCase();
      }
      if (rawInfinitif) {
        wordItem.infinitif = rawInfinitif.toLowerCase();
      }

      return wordItem;
    });
  } else {
    const tokens = tokenizeSentence(sentence);
    if (tokens.length === 0) {
      throw new Error("Aucun mot n'a pu être extrait de la phrase générée");
    }

    words = tokens.map((token, index) => {
      if (isPunctuationToken(token)) {
        return {
          position: index + 1,
          word: token,
          nature: "ponctuation",
          category: "ponctuation",
        };
      }

      return {
        position: index + 1,
        word: token,
        nature: "à préciser",
        category: "autre",
      };
    });
  }

  return {
    sentence,
    level: context.level,
    theme: context.theme || "libre",
    provider: context.provider,
    model: context.model,
    words,
  };
}

function normalizeGeneratedPayloadList(payload, context, requestedCount) {
  const rawEntries = Array.isArray(payload?.sentences)
    ? payload.sentences
    : Array.isArray(payload?.phrases)
      ? payload.phrases
      : payload && typeof payload === "object"
        ? [payload]
        : [];

  const normalizedEntries = rawEntries
    .map((entry) => normalizeGeneratedPayload(entry, context))
    .filter((entry) => Boolean(entry?.sentence));

  if (normalizedEntries.length === 0) {
    throw new Error("Aucune phrase exploitable n'a été renvoyée par le fournisseur IA");
  }

  return normalizedEntries.slice(0, requestedCount);
}

function normalizeRequiredNatureFilters(value) {
  if (Array.isArray(value)) {
    return Array.from(
      new Set(
        value
          .map((item) => resolveNatureFamily(item))
          .filter(Boolean)
      )
    );
  }
  return Array.from(
    new Set(
      String(value || "")
        .split(/[,;]+/)
        .map((item) => resolveNatureFamily(item))
        .filter(Boolean)
    )
  );
}

function normalizeEndingsFilter(value) {
  if (Array.isArray(value)) {
    return value.map((e) => normalizeText(e).toLowerCase().replace(/^[-'"]+|[-'"]+$/g, '')).filter(Boolean);
  }
  const str = String(value || '').trim();
  if (!str) {
    return [];
  }
  const tokens = str.includes(',') || str.includes(';') ? str.split(/[,;]+/) : str.split(/\s+/);
  return tokens
    .map((e) => normalizeText(e).toLowerCase().replace(/^[-'"]+|[-'"]+$/g, ''))
    .filter(Boolean);
}

function normalizeWordsFilter(value) {
  if (Array.isArray(value)) {
    return value.map((w) => normalizeText(w).toLowerCase().replace(/^[-'"]+|[-'"]+$/g, '')).filter(Boolean);
  }
  const str = String(value || '').trim();
  if (!str) {
    return [];
  }
  const tokens = str.includes(',') || str.includes(';') ? str.split(/[,;]+/) : str.split(/\s+/);
  return tokens
    .map((w) => normalizeText(w).toLowerCase().replace(/^[-'"]+|[-'"]+$/g, ''))
    .filter(Boolean);
}

function buildGeneratedSentenceFromRow(row) {
  const parsedPayload = parseJsonSafely(row?.payload);
  const payload = parsedPayload && typeof parsedPayload === "object"
    ? parsedPayload
    : {
      sentence: row?.sentence || "",
      words: [],
    };

  return {
    id: row?.id,
    compteur: Number(row?.compteur || 0),
    created_at: row?.created_at || null,
    createdAt: row?.created_at || null,
    ...normalizeGeneratedPayload(payload, {
      level: row?.level || payload?.level || "CE1",
      theme: row?.theme || payload?.theme || "libre",
      provider: row?.provider || payload?.provider || "",
      model: row?.model || payload?.model || "",
    }),
  };
}

function sentenceContainsRequiredNatures(sentence, requiredNatureKeys) {
  if (!Array.isArray(requiredNatureKeys) || requiredNatureKeys.length === 0) {
    return true;
  }

  const words = Array.isArray(sentence?.words) ? sentence.words : [];

  return requiredNatureKeys.every((requiredNature) => {
    const requiredFamily = resolveNatureFamily(requiredNature);

    return words.some((item) => {
      const natureFamily = resolveNatureFamily(item?.nature);
      return Boolean(natureFamily) && natureFamily !== "ponctuation" && natureFamily === requiredFamily;
    });
  });
}

function getSentenceVerbsCount(sentence, requireInfinitive = true) {
  const words = Array.isArray(sentence?.words) ? sentence.words : [];
  return words.filter((word) => {
    const nature = normalizeText(word?.nature || '').toLowerCase();
    const isVerb = (nature === 'verbe' || /\bverbe\b/.test(nature)) && !nature.includes('adverbe');
    return isVerb && (!requireInfinitive || Boolean(word?.infinitif));
  }).length;
}

function selectPracticeSentences(sentences, requestedCount) {
  const groupedByCounter = new Map();

  sentences.forEach((sentence) => {
    const counter = Number(sentence?.compteur || 0);
    if (!groupedByCounter.has(counter)) {
      groupedByCounter.set(counter, []);
    }

    groupedByCounter.get(counter).push(sentence);
  });

  const orderedCounters = Array.from(groupedByCounter.keys()).sort((first, second) => first - second);
  const selectedSentences = [];

  orderedCounters.forEach((counter) => {
    if (selectedSentences.length >= requestedCount) {
      return;
    }

    const shuffledGroup = [...groupedByCounter.get(counter)].sort(() => Math.random() - 0.5);
    selectedSentences.push(...shuffledGroup.slice(0, requestedCount - selectedSentences.length));
  });

  return selectedSentences;
}

function buildSentencePrompt({ level, theme, maxWords, customInstruction, phraseCount }) {
  const extraInstruction = normalizeText(customInstruction);
  const cleanTheme = normalizeText(theme, "vie quotidienne");

  return [
    "Rôle : assistant de français pour l'école élémentaire.",
    `Produit ${phraseCount} phrase(s) très simple(s) pour ${level}, thème \"${cleanTheme}\", avec ${maxWords} mots maximum hors ponctuation par phrase.`,
    "Utilise un vocabulaire concret, positif et adapté au CE1/CE2.",
    extraInstruction ? `Contrainte : ${extraInstruction}` : "",
    "Règle obligatoire de segmentation : en cas d'élision avec apostrophe, sépare toujours en deux mots distincts dans words[].",
    "Exemples obligatoires : « J'ai » => [\"J'\", \"ai\"] ; « L'artiste » => [\"L'\", \"artiste\"].",
    "Le token avant apostrophe garde l'apostrophe (ex: J', L').",
    "Attribue une nature grammaticale juste pour chaque token séparé (ex: J' = pronom ; L' devant un nom = déterminant ; ai = verbe ; artiste = nom commun).",
    "Pour chaque token de nature 'verbe', ajoute obligatoirement le champ \"temps\" ('présent', 'imparfait', 'futur simple', 'passé composé', 'infinitif') et le champ \"infinitif\" (ex: \"dormir\"). Pour les autres mots, ne mets pas ces champs.",
    "Réponds uniquement avec un JSON valide, sans Markdown.",
    'Format attendu : {"sentences":[{"sentence":"Le petit chat dort.","words":[{"position":1,"word":"Le","nature":"déterminant","category":"mot variable"},{"position":2,"word":"petit","nature":"adjectif qualificatif","category":"mot variable"},{"position":3,"word":"chat","nature":"nom commun","category":"mot variable"},{"position":4,"word":"dort","nature":"verbe","category":"mot variable","temps":"présent","infinitif":"dormir"},{"position":5,"word":".","nature":"ponctuation","category":"ponctuation"}]}]}',
    "Chaque entrée de sentences doit suivre exactement l'ordre des mots de la phrase, ponctuation comprise.",
  ]
    .filter(Boolean)
    .join("\n");
}

function estimateOutputTokenLimit(phraseCount, maxWords) {
  const estimatedWordObjects = phraseCount * (maxWords + 1);
  const estimated = (estimatedWordObjects * 45) + (phraseCount * 120);

  return Math.min(Math.max(estimated, 600), 5000);
}

async function parseErrorResponse(response, fallbackMessage) {
  const rawText = await response.text();
  const json = parseJsonSafely(rawText);

  return {
    message:
      json?.error?.message ||
      json?.error ||
      json?.message ||
      rawText ||
      fallbackMessage,
    providerContent: rawText || "",
  };
}

async function fetchWithTimeout(url, options, timeoutMs = 60000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Le fournisseur IA a mis trop de temps à répondre");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function requestOpenAiLikeCompletion(providerConfig, prompt, endpoint, outputTokenLimit) {
  const response = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${providerConfig.apiKey}`,
    },
    body: JSON.stringify({
      model: providerConfig.model,
      temperature: 0.2,
      max_tokens: outputTokenLimit,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: "Tu produis uniquement du JSON valide pour une application scolaire en français.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  if (!response.ok) {
    const { message, providerContent } = await parseErrorResponse(
      response,
      `Erreur lors de l'appel à ${providerConfig.label}`
    );
    throw createProviderError(message, providerContent);
  }

  const data = await response.json();
  const choice = data?.choices?.[0] || {};

  return {
    content: choice?.message?.content || "",
    finishReason: String(choice?.finish_reason || ""),
    usage: data?.usage || null,
  };
}

async function requestGeminiCompletion(providerConfig, prompt, outputTokenLimit) {
  const response = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${providerConfig.model}:generateContent?key=${providerConfig.apiKey}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          topP: 0.1,
          maxOutputTokens: outputTokenLimit,
          responseMimeType: "application/json",
        },
      }),
    }
  );

  if (!response.ok) {
    const { message, providerContent } = await parseErrorResponse(
      response,
      "Erreur lors de l'appel à Gemini"
    );
    throw createProviderError(message, providerContent);
  }

  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts;
  return Array.isArray(parts) ? parts.map((part) => part?.text || "").join("\n") : "";
}

function getProviderSetup(providerId) {
  const provider = PROVIDERS[providerId] || PROVIDERS.openai;
  return {
    ...provider,
    apiKey: normalizeText(process.env[provider.apiKeyEnv]),
    model: normalizeText(process.env[provider.modelEnv], provider.defaultModel),
  };
}

router.get('/providers', (req, res) => {
  const providers = Object.values(PROVIDERS).map((provider) => {
    const setup = getProviderSetup(provider.id);
    return {
      id: provider.id,
      label: provider.label,
      configured: Boolean(setup.apiKey),
      model: setup.model,
    };
  });

  return res.json({ providers });
});

async function storeGeneratedSentences(sentences) {
  const insertedSentences = [];

  for (const sentenceEntry of sentences) {
    const serializedPayload = JSON.stringify(sentenceEntry);
    const insertResult = await runAsync(
      `INSERT INTO generated_sentences (sentence, level, theme, provider, model, payload, compteur)
       VALUES (?, ?, ?, ?, ?, ?, 0)`,
      [
        sentenceEntry.sentence,
        sentenceEntry.level || null,
        sentenceEntry.theme || null,
        sentenceEntry.provider || null,
        sentenceEntry.model || null,
        serializedPayload,
      ]
    );

    const insertedRow = await getAsync(
      `SELECT id, compteur, created_at
       FROM generated_sentences
       WHERE id = ?`,
      [insertResult.lastID]
    );

    insertedSentences.push({
      ...sentenceEntry,
      id: insertedRow?.id || insertResult.lastID,
      compteur: insertedRow?.compteur ?? 0,
      createdAt: insertedRow?.created_at || null,
    });
  }

  return insertedSentences;
}

function buildGeneratedSentenceSignature(entry) {
  return [
    normalizeText(entry?.sentence).toLowerCase(),
    normalizeText(entry?.level).toUpperCase(),
    normalizeText(entry?.theme).toLowerCase(),
    normalizeText(entry?.provider).toLowerCase(),
    normalizeText(entry?.model).toLowerCase(),
  ].join("::");
}

function normalizeImportedGeneratedSentenceEntry(entry, index = 0) {
  if (!entry || typeof entry !== "object") {
    throw new Error(`L'entrée ${index + 1} du fichier JSON est invalide`);
  }

  const payloadSource = entry.payload && typeof entry.payload === "object"
    ? entry.payload
    : typeof entry.payload === "string"
      ? parseJsonSafely(entry.payload)
      : entry;

  if (!payloadSource || typeof payloadSource !== "object") {
    throw new Error(`Le contenu de l'entrée ${index + 1} ne contient pas de phrase exploitable`);
  }

  const level = normalizeText(entry.level || payloadSource.level, "CE1").toUpperCase();
  if (level && !ALLOWED_LEVELS.has(level)) {
    throw new Error(`Le niveau de l'entrée ${index + 1} doit être CE1 ou CE2`);
  }

  const normalizedEntry = normalizeGeneratedPayload(payloadSource, {
    level,
    theme: normalizeText(entry.theme || payloadSource.theme, "libre"),
    provider: normalizeText(entry.provider || payloadSource.provider),
    model: normalizeText(entry.model || payloadSource.model),
  });

  const parsedCounter = Number(entry.compteur ?? entry.counter ?? 0);

  return {
    ...normalizedEntry,
    compteur: Number.isNaN(parsedCounter) ? 0 : Math.max(0, Math.round(parsedCounter)),
    createdAt: normalizeText(entry.created_at || entry.createdAt) || null,
  };
}

function buildGeneratedSentenceExportItem(row) {
  const parsedPayload = parseJsonSafely(row.payload);
  const payload = parsedPayload && typeof parsedPayload === "object"
    ? parsedPayload
    : {
      sentence: row.sentence,
      level: row.level || "",
      theme: row.theme || "",
      provider: row.provider || "",
      model: row.model || "",
      words: [],
    };

  const normalized = normalizeGeneratedPayload(payload, {
    level: row.level || payload.level || "CE1",
    theme: row.theme || payload.theme || "libre",
    provider: row.provider || payload.provider || "",
    model: row.model || payload.model || "",
  });

  return {
    id: row.id,
    sentence: row.sentence,
    level: row.level || normalized.level || "",
    theme: row.theme || normalized.theme || "",
    provider: row.provider || normalized.provider || "",
    model: row.model || normalized.model || "",
    compteur: Number(row.compteur || 0),
    created_at: row.created_at || null,
    payload: normalized,
  };
}

async function getGeneratedSentenceRowById(sentenceId) {
  return getAsync(
    `SELECT id, sentence, level, theme, provider, model, payload, compteur, created_at
     FROM generated_sentences
     WHERE id = ?`,
    [sentenceId]
  );
}

async function storeImportedGeneratedSentences(sentences) {
  const existingRows = await allAsync(
    `SELECT sentence, level, theme, provider, model
     FROM generated_sentences`
  );
  const existingKeys = new Set(existingRows.map((row) => buildGeneratedSentenceSignature(row)));
  const payloadKeys = new Set();
  const insertedSentences = [];
  let skippedDuplicates = 0;

  for (const sentenceEntry of sentences) {
    const signature = buildGeneratedSentenceSignature(sentenceEntry);
    if (existingKeys.has(signature) || payloadKeys.has(signature)) {
      skippedDuplicates += 1;
      continue;
    }

    payloadKeys.add(signature);
    existingKeys.add(signature);

    const serializedPayload = JSON.stringify({
      sentence: sentenceEntry.sentence,
      level: sentenceEntry.level || null,
      theme: sentenceEntry.theme || null,
      provider: sentenceEntry.provider || null,
      model: sentenceEntry.model || null,
      words: Array.isArray(sentenceEntry.words) ? sentenceEntry.words : [],
    });

    const insertResult = sentenceEntry.createdAt
      ? await runAsync(
        `INSERT INTO generated_sentences (sentence, level, theme, provider, model, payload, compteur, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sentenceEntry.sentence,
          sentenceEntry.level || null,
          sentenceEntry.theme || null,
          sentenceEntry.provider || null,
          sentenceEntry.model || null,
          serializedPayload,
          Number(sentenceEntry.compteur || 0),
          sentenceEntry.createdAt,
        ]
      )
      : await runAsync(
        `INSERT INTO generated_sentences (sentence, level, theme, provider, model, payload, compteur)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          sentenceEntry.sentence,
          sentenceEntry.level || null,
          sentenceEntry.theme || null,
          sentenceEntry.provider || null,
          sentenceEntry.model || null,
          serializedPayload,
          Number(sentenceEntry.compteur || 0),
        ]
      );

    const insertedRow = await getAsync(
      `SELECT id, compteur, created_at
       FROM generated_sentences
       WHERE id = ?`,
      [insertResult.lastID]
    );

    insertedSentences.push({
      ...sentenceEntry,
      id: insertedRow?.id || insertResult.lastID,
      compteur: insertedRow?.compteur ?? sentenceEntry.compteur ?? 0,
      createdAt: insertedRow?.created_at || sentenceEntry.createdAt || null,
    });
  }

  return { insertedSentences, skippedDuplicates };
}

function buildGeneratedSentenceFilters(query = {}) {
  const where = [];
  const params = [];
  const level = normalizeText(query?.level).toUpperCase();
  const theme = normalizeText(query?.theme).toLowerCase();
  const search = normalizeText(query?.search).toLowerCase();
  const type = normalizeText(query?.type).toLowerCase();

  if (level) {
    if (!ALLOWED_LEVELS.has(level)) {
      throw new Error('Le niveau doit être CE1 ou CE2');
    }
    where.push('UPPER(level) = ?');
    params.push(level);
  }

  if (theme) {
    where.push('LOWER(theme) LIKE ?');
    params.push(`%${theme}%`);
  }

  if (search) {
    where.push('LOWER(sentence) LIKE ?');
    params.push(`%${search}%`);
  }

  if (type) {
    where.push("COALESCE(LOWER(type), 'grammaire') = ?");
    params.push(type);
  }

  return { where, params };
}

async function getLeastUsedSentence(level, theme) {
  const attempts = [];
  const normalizedLevel = normalizeText(level).toUpperCase();
  const normalizedTheme = normalizeText(theme).toLowerCase();

  if (normalizedLevel && normalizedTheme) {
    attempts.push({ level: normalizedLevel, theme: normalizedTheme });
  }
  if (normalizedLevel) {
    attempts.push({ level: normalizedLevel, theme: "" });
  }
  if (normalizedTheme) {
    attempts.push({ level: "", theme: normalizedTheme });
  }
  attempts.push({ level: "", theme: "" });

  const seenKeys = new Set();

  for (const attempt of attempts) {
    const key = `${attempt.level}|${attempt.theme}`;
    if (seenKeys.has(key)) {
      continue;
    }
    seenKeys.add(key);

    const where = [];
    const params = [];

    if (attempt.level) {
      where.push("UPPER(level) = ?");
      params.push(attempt.level);
    }

    if (attempt.theme) {
      where.push("LOWER(theme) = ?");
      params.push(attempt.theme);
    }

    const row = await getAsync(
      `SELECT *
       FROM generated_sentences
       ${where.length > 0 ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY COALESCE(compteur, 0) ASC, id ASC
       LIMIT 1`,
      params
    );

    if (row) {
      return row;
    }
  }

  return null;
}

router.get('/generated-sentences', async (req, res) => {
  try {
    const parsedLimit = Number(req.query?.limit);
    const limit = Number.isNaN(parsedLimit)
      ? 100
      : Math.min(Math.max(Math.round(parsedLimit), 1), 500);
    const { where, params } = buildGeneratedSentenceFilters(req.query);
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const rawTense = req.query?.tense || req.query?.temps || '';
    const tense = normalizeText(rawTense).toLowerCase();
    const rawInfinitive = req.query?.infinitiveEnding || req.query?.infinitive_ending || req.query?.infinitive || '';
    const infinitiveEnding = normalizeText(rawInfinitive).toLowerCase().replace(/^[-'"]+|[-'"]+$/g, '');
    const conjugatedEndings = normalizeEndingsFilter(req.query?.conjugatedEndings || req.query?.endings || req.query?.ending);
    const targetWords = normalizeWordsFilter(req.query?.words || req.query?.word || req.query?.mots || req.query?.mot);
    const requiredNatureKeys = normalizeRequiredNatureFilters(
      req.query?.requiredNatures || req.query?.required_natures || req.query?.natures || req.query?.nature
    );

    const hasActivityFilters = Boolean(
      tense ||
      infinitiveEnding ||
      conjugatedEndings.length > 0 ||
      targetWords.length > 0 ||
      requiredNatureKeys.length > 0
    );

    if (hasActivityFilters) {
      const rows = await allAsync(
        `SELECT id, sentence, level, theme, provider, model, payload, compteur, created_at
         FROM generated_sentences
         ${whereClause}
         ORDER BY COALESCE(compteur, 0) ASC, id DESC`,
        params
      );

      const candidateSentences = rows.map((row) => buildGeneratedSentenceFromRow(row));

      const filteredSentences = candidateSentences.filter((sentence) => {
        if (tense || infinitiveEnding || conjugatedEndings.length > 0) {
          if (!sentenceContainsVerbWithEnding(sentence, conjugatedEndings, infinitiveEnding, tense)) {
            return false;
          }
        }
        if (targetWords.length > 0) {
          if (!sentenceContainsAnyWord(sentence, targetWords)) {
            return false;
          }
        }
        if (requiredNatureKeys.length > 0) {
          if (!sentenceContainsRequiredNatures(sentence, requiredNatureKeys)) {
            return false;
          }
        }
        return true;
      });

      return res.json({
        total: filteredSentences.length,
        sentences: filteredSentences.slice(0, limit),
      });
    }

    const [rows, totalRow] = await Promise.all([
      allAsync(
        `SELECT id, sentence, level, theme, provider, model, payload, compteur, created_at
         FROM generated_sentences
         ${whereClause}
         ORDER BY COALESCE(compteur, 0) ASC, id DESC
         LIMIT ?`,
        [...params, limit]
      ),
      getAsync(
        `SELECT COUNT(*) AS total
         FROM generated_sentences
         ${whereClause}`,
        params
      ),
    ]);

    return res.json({
      total: totalRow?.total ?? rows.length,
      sentences: rows.map((row) => buildGeneratedSentenceFromRow(row)),
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors du chargement des phrases générées',
    });
  }
});

router.get('/generated-sentences/export', async (req, res) => {
  try {
    const { where, params } = buildGeneratedSentenceFilters(req.query);
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await allAsync(
      `SELECT id, sentence, level, theme, provider, model, compteur, created_at, payload
       FROM generated_sentences
       ${whereClause}
       ORDER BY COALESCE(compteur, 0) ASC, id DESC`,
      params
    );

    return res.json({
      exportedAt: new Date().toISOString(),
      total: rows.length,
      sentences: rows.map((row) => buildGeneratedSentenceExportItem(row)),
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors de l\'export JSON des phrases générées',
    });
  }
});

router.get('/generated-sentences/:id', async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return next();
    }
    const sentenceId = Number(req.params.id);
    if (Number.isNaN(sentenceId)) {
      return res.status(400).json({ error: 'Identifiant de phrase invalide' });
    }

    const row = await getGeneratedSentenceRowById(sentenceId);
    if (!row) {
      return res.status(404).json({ error: 'Phrase non trouvée' });
    }

    return res.json({
      sentence: buildGeneratedSentenceFromRow(row),
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors du chargement de la phrase',
    });
  }
});

router.put('/generated-sentences/:id', async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return next();
    }
    const sentenceId = Number(req.params.id);
    if (Number.isNaN(sentenceId)) {
      return res.status(400).json({ error: 'Identifiant de phrase invalide' });
    }

    const row = await getGeneratedSentenceRowById(sentenceId);
    if (!row) {
      return res.status(404).json({ error: 'Phrase non trouvée' });
    }

    const parsedPayload = parseJsonSafely(row.payload);
    const payload = parsedPayload && typeof parsedPayload === 'object'
      ? parsedPayload
      : {
        sentence: row.sentence,
        words: [],
        level: row.level || 'CE1',
        theme: row.theme || 'libre',
        provider: row.provider || '',
        model: row.model || '',
      };

    const nextSentence = normalizeText(req.body?.sentence || payload.sentence || row.sentence);
    if (!nextSentence) {
      return res.status(400).json({
        error: 'La phrase est obligatoire pour enregistrer les corrections',
      });
    }

    const requestedWords = Array.isArray(req.body?.words)
      ? req.body.words
      : Array.isArray(payload.words)
        ? payload.words
        : [];

    const normalizedEntry = normalizeGeneratedPayload(
      {
        sentence: nextSentence,
        words: requestedWords,
      },
      {
        level: normalizeText(row.level || payload.level, 'CE1').toUpperCase(),
        theme: normalizeText(row.theme || payload.theme, 'libre'),
        provider: normalizeText(row.provider || payload.provider),
        model: normalizeText(row.model || payload.model),
      }
    );

    const serializedPayload = JSON.stringify({
      sentence: normalizedEntry.sentence,
      words: normalizedEntry.words,
      level: normalizedEntry.level,
      theme: normalizedEntry.theme,
      provider: normalizedEntry.provider,
      model: normalizedEntry.model,
    });

    await runAsync(
      `UPDATE generated_sentences
       SET sentence = ?, payload = ?
       WHERE id = ?`,
      [normalizedEntry.sentence, serializedPayload, sentenceId]
    );

    const updatedRow = await getGeneratedSentenceRowById(sentenceId);

    return res.json({
      sentence: buildGeneratedSentenceFromRow(updatedRow),
    });
  } catch (err) {
    return res.status(400).json({
      error: err.message || 'Erreur lors de la mise à jour de la phrase',
    });
  }
});

router.get('/generated-sentences/practice', async (req, res) => {
  try {
    const parsedCount = Number(req.query?.count);
    const requestedCount = Number.isNaN(parsedCount)
      ? 1
      : Math.min(Math.max(Math.round(parsedCount), 1), 20);
    const level = normalizeText(req.query?.level).toUpperCase();
    const theme = normalizeText(req.query?.theme);
    const requiredNatureKeys = normalizeRequiredNatureFilters(
      req.query?.requiredNatures || req.query?.required_natures
    );
    const minVerbsParam = req.query?.minVerbs ?? req.query?.min_verbs;
    const maxVerbsParam = req.query?.maxVerbs ?? req.query?.max_verbs;
    const minVerbs = minVerbsParam !== undefined && minVerbsParam !== '' ? Number(minVerbsParam) : null;
    const maxVerbs = maxVerbsParam !== undefined && maxVerbsParam !== '' ? Number(maxVerbsParam) : null;

    if (level && !ALLOWED_LEVELS.has(level)) {
      return res.status(400).json({ error: 'Le niveau doit être CE1 ou CE2' });
    }

    const where = [];
    const params = [];

    if (level) {
      where.push('UPPER(level) = ?');
      params.push(level);
    }

    if (theme) {
      where.push('LOWER(theme) LIKE ?');
      params.push(`%${theme.toLowerCase()}%`);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await allAsync(
      `SELECT id, sentence, level, theme, provider, model, payload, compteur, created_at
       FROM generated_sentences
       ${whereClause}
       ORDER BY COALESCE(compteur, 0) ASC, id DESC`,
      params
    );

    const eligibleSentences = rows
      .map((row) => buildGeneratedSentenceFromRow(row))
      .filter((sentence) => {
        if (!sentenceContainsRequiredNatures(sentence, requiredNatureKeys)) {
          return false;
        }
        if (minVerbs !== null && !Number.isNaN(minVerbs)) {
          if (getSentenceVerbsCount(sentence, true) < minVerbs) {
            return false;
          }
        }
        if (maxVerbs !== null && !Number.isNaN(maxVerbs)) {
          if (getSentenceVerbsCount(sentence, true) > maxVerbs) {
            return false;
          }
        }
        return true;
      });

    if (eligibleSentences.length === 0) {
      return res.status(404).json({
        error: 'Aucune phrase générée ne correspond aux paramètres demandés.',
      });
    }

    const selectedSentences = selectPracticeSentences(eligibleSentences, requestedCount);

    for (const sentence of selectedSentences) {
      await runAsync(
        'UPDATE generated_sentences SET compteur = COALESCE(compteur, 0) + 1 WHERE id = ?',
        [sentence.id]
      );
      sentence.compteur = Number(sentence.compteur || 0) + 1;
    }

    return res.json({
      requestedCount,
      returnedCount: selectedSentences.length,
      totalAvailable: eligibleSentences.length,
      sentences: selectedSentences,
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors de la récupération des phrases pour l\'activité',
    });
  }
});

function cleanTense(value) {
  return normalizeText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function tenseMatches(wordTense, targetTense) {
  const cleanTarget = cleanTense(targetTense);
  if (!cleanTarget) {
    return true;
  }
  const cleanWord = cleanTense(wordTense);
  if (!cleanWord) {
    return false;
  }
  if (cleanWord === cleanTarget) {
    return true;
  }
  if ((cleanTarget === "futur" || cleanTarget === "future") && cleanWord.startsWith("futur")) {
    return true;
  }
  if (cleanTarget === "present" && cleanWord.startsWith("present")) {
    return true;
  }
  if ((cleanTarget === "passe compose" || cleanTarget === "passe-compose") && cleanWord.replace("-", " ") === "passe compose") {
    return true;
  }
  return cleanWord.includes(cleanTarget) || cleanTarget.includes(cleanWord);
}

function sentenceContainsVerbWithEnding(sentence, sentenceEndings = [], infinitiveEnding = '', targetTense = '') {
  const words = Array.isArray(sentence?.words) ? sentence.words : [];

  if (words.length > 0) {
    const hasEndings = Array.isArray(sentenceEndings) && sentenceEndings.length > 0;
    return words.some((word) => {
      const wordStr = normalizeText(word?.word || '').toLowerCase();
      const nature = normalizeText(word?.nature || '').toLowerCase();
      const infinitif = normalizeText(word?.infinitif || '').toLowerCase();
      const wordTemps = normalizeText(word?.temps || '').toLowerCase();

      // Vérifier que c'est un verbe ET pas un adverbe
      const isVerb = (nature === 'verbe' || /\bverbe\b/.test(nature)) && !nature.includes('adverbe');
      const matchesInfinitive = !infinitiveEnding || (infinitif && infinitif.endsWith(infinitiveEnding));
      const matchesTense = !targetTense || (wordTemps && tenseMatches(wordTemps, targetTense));
      const matchesEnding = !hasEndings || sentenceEndings.some((ending) => wordStr.endsWith(ending));

      return (
        isVerb &&
        matchesInfinitive &&
        matchesTense &&
        matchesEnding
      );
    });
  }
  return false;
}

function sentenceContainsAnyWord(sentence, targetWords = []) {
  if (!Array.isArray(targetWords) || targetWords.length === 0) {
    return true;
  }
  const wordsList = Array.isArray(sentence?.words) ? sentence.words : [];
  const normalizedTargets = targetWords
    .map((w) => normalizeText(w).toLowerCase().replace(/^[-'"]+|[-'"]+$/g, ''))
    .filter(Boolean);

  if (normalizedTargets.length === 0) {
    return true;
  }

  if (wordsList.length > 0) {
    return wordsList.some((wordObj) => {
      const wordStr = normalizeText(wordObj?.word || '')
        .toLowerCase()
        .replace(/^[.,!?;:«»"']+|[.,!?;:«»"']+$/g, '');
      return normalizedTargets.includes(wordStr);
    });
  }

  const rawWords = String(sentence?.sentence || '')
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^[.,!?;:«»"']+|[.,!?;:«»"']+$/g, ''));
  return rawWords.some((w) => normalizedTargets.includes(w));
}


function selectBalancedSentencesByEnding(candidateSentences, validEndings, requestedCount, infinitiveEnding = '', targetTense = '', strict = false) {
  const poolByEnding = new Map();
  for (const ending of validEndings) {
    const eligible = candidateSentences.filter((sentence) =>
      sentenceContainsVerbWithEnding(sentence, [ending], infinitiveEnding, targetTense)
    );
    if (eligible.length > 0) {
      poolByEnding.set(ending, eligible);
    }
  }

  const missingEndings = validEndings.filter((e) => !poolByEnding.has(e));

  if (poolByEnding.size === 0) {
    return {
      selectedSentences: [],
      availableEndings: [],
      missingEndings,
      totalAvailable: 0,
      strictErrors: strict ? ['Aucune phrase trouvée pour les critères spécifiés'] : [],
    };
  }

  const availableEndings = validEndings.filter((e) => poolByEnding.has(e));
  const selectedSentences = [];
  const usedIds = new Set();

  // Pour chaque terminaison, préparer une file de phrases ordonnée par compteur croissant
  // avec un léger mélange aléatoire pour départager les égalités
  const queuesByEnding = new Map();
  for (const ending of availableEndings) {
    const pool = poolByEnding.get(ending);
    const sorted = [...pool].sort((a, b) => {
      const countDiff = (Number(a.compteur) || 0) - (Number(b.compteur) || 0);
      if (countDiff !== 0) return countDiff;
      return Math.random() - 0.5;
    });
    queuesByEnding.set(ending, sorted);
  }

  // Étape 1 : Garantir au moins une phrase pour chaque terminaison demandée disponible
  for (const ending of availableEndings) {
    if (selectedSentences.length >= requestedCount) {
      break;
    }
    const queue = queuesByEnding.get(ending);
    const index = queue.findIndex((sentence) => !usedIds.has(sentence.id));
    if (index !== -1) {
      const [sentence] = queue.splice(index, 1);
      usedIds.add(sentence.id);
      selectedSentences.push({
        ...sentence,
        targetEnding: ending,
      });
    }
  }

  // Étape 2 : Compléter jusqu'à requestedCount en alternant équitablement entre les terminaisons (round-robin)
  let endingCursor = 0;
  let consecutiveMisses = 0;
  while (selectedSentences.length < requestedCount && consecutiveMisses < availableEndings.length) {
    const ending = availableEndings[endingCursor % availableEndings.length];
    const queue = queuesByEnding.get(ending);
    const index = queue.findIndex((sentence) => !usedIds.has(sentence.id));

    if (index !== -1) {
      const [sentence] = queue.splice(index, 1);
      usedIds.add(sentence.id);
      selectedSentences.push({
        ...sentence,
        targetEnding: ending,
      });
      consecutiveMisses = 0;
    } else {
      consecutiveMisses += 1;
    }

    endingCursor += 1;
  }

  // Étape 3 : Si on n'a toujours pas atteint requestedCount (ex: pool restreint), chercher parmi les phrases restantes
  if (selectedSentences.length < requestedCount) {
    for (const ending of availableEndings) {
      const queue = queuesByEnding.get(ending);
      while (queue.length > 0 && selectedSentences.length < requestedCount) {
        const sentence = queue.shift();
        if (!usedIds.has(sentence.id)) {
          usedIds.add(sentence.id);
          selectedSentences.push({
            ...sentence,
            targetEnding: ending,
          });
        }
      }
    }
  }

  const strictErrors = [];
  if (strict) {
    if (missingEndings.length > 0) {
      strictErrors.push(
        `aucune phrase trouvée pour la ou les terminaisons suivantes : ${missingEndings.map((e) => `-${e}`).join(', ')}`
      );
    }
    if (selectedSentences.length < requestedCount) {
      strictErrors.push(
        `${requestedCount} phrase${requestedCount > 1 ? 's' : ''} demandée${requestedCount > 1 ? 's' : ''}, mais seulement ${selectedSentences.length} disponible${selectedSentences.length > 1 ? 's' : ''}`
      );
    }
  }

  // Étape 4 : Mélanger l'ordre final pour ne pas avoir un ordre prévisible
  const finalSentences = [...selectedSentences].sort(() => Math.random() - 0.5);
  const totalAvailable = Array.from(poolByEnding.values()).reduce((sum, list) => sum + list.length, 0);

  return {
    selectedSentences: finalSentences,
    availableEndings,
    missingEndings,
    totalAvailable,
    strictErrors,
  };
}

router.get('/verbs-by-ending', async (req, res) => {
  try {
    const endingsParam = req.query?.conjugatedEndings || '';
    const rawInfinitiveParam = req.query?.infinitiveEnding || req.query?.infinitive_ending || req.query?.infinitive || '';
    const infinitiveEndingParam = normalizeText(rawInfinitiveParam).toLowerCase().replace(/^[-'"]+|[-'"]+$/g, '');
    const rawTenseParam = req.query?.tense || req.query?.temps || '';
    const tenseParam = normalizeText(rawTenseParam).toLowerCase();
    const rawStrictParam = req.query?.strict ?? req.query?.strictConstraints ?? req.query?.strictMode;
    const isStrict = rawStrictParam === 'true' || rawStrictParam === '1' || rawStrictParam === true;
    const requestedCountParam = Number(req.query?.count) || 3;
    const requestedCount = Math.min(Math.max(Math.round(requestedCountParam), 1), 20);

    if (!endingsParam) {
      return res.status(400).json({ error: 'Les terminaisons doivent être spécifiées (paramètre conjugatedEndings)' });
    }

    const endings = Array.isArray(endingsParam)
      ? endingsParam.map((e) => normalizeText(e).toLowerCase())
      : normalizeText(endingsParam).toLowerCase().split(',').map((e) => e.trim());

    const validEndings = endings.filter((e) => e.length > 0);
    if (validEndings.length === 0) {
      return res.status(400).json({ error: 'Aucune terminaison valide fournie' });
    }

    const rawLevel = normalizeText(req.query?.level).toUpperCase();
    const rawTheme = normalizeText(req.query?.theme).toLowerCase();
    const where = [];
    const params = [];
    if (rawLevel) {
      where.push('UPPER(level) = ?');
      params.push(rawLevel);
    }
    if (rawTheme) {
      where.push('LOWER(theme) LIKE ?');
      params.push(`%${rawTheme}%`);
    }
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const rows = await allAsync(
      `SELECT id, sentence, level, theme, provider, model, payload, compteur, created_at
       FROM generated_sentences
       ${whereClause}
       ORDER BY COALESCE(compteur, 0) ASC, id DESC`,
      params
    );
    const candidateSentences = rows.map((row) => buildGeneratedSentenceFromRow(row));

    const { selectedSentences, missingEndings, totalAvailable, strictErrors } = selectBalancedSentencesByEnding(
      candidateSentences,
      validEndings,
      requestedCount,
      infinitiveEndingParam,
      tenseParam,
      isStrict
    );

    if (isStrict && strictErrors.length > 0) {
      return res.status(400).json({
        error: `Mode strict : ${strictErrors.join(' ; ')}.`,
        missingEndings,
        requestedCount,
        availableCount: selectedSentences.length,
      });
    }

    if (selectedSentences.length === 0) {
      const filterDetails = [];
      if (infinitiveEndingParam) filterDetails.push(`à l'infinitif en -${infinitiveEndingParam}`);
      if (tenseParam) filterDetails.push(`au temps "${tenseParam}"`);
      const detailsStr = filterDetails.length > 0 ? ` avec des verbes ${filterDetails.join(' et ')}` : '';
      return res.status(404).json({
        error: `Aucune phrase${detailsStr} finissant par ces terminaisons n'a été trouvée`,
      });
    }

    // Mettre à jour le compteur pour chaque phrase sélectionnée
    for (const sentence of selectedSentences) {
      await runAsync(
        'UPDATE generated_sentences SET compteur = COALESCE(compteur, 0) + 1 WHERE id = ?',
        [sentence.id]
      );
      sentence.compteur = Number(sentence.compteur || 0) + 1;
    }

    return res.json({
      requestedCount,
      returnedCount: selectedSentences.length,
      totalAvailable,
      sentences: selectedSentences,
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors de la récupération des phrases avec verbes finissant par les terminaisons spécifiées',
    });
  }
});

function sentenceContainsWord(sentence, targetWord) {
  const normalizedTarget = normalizeText(targetWord)
    .toLowerCase()
    .replace(/^[.,!?;:«»"']+|[.,!?;:«»"']+$/g, '');
  if (!normalizedTarget) {
    return false;
  }
  const wordsList = Array.isArray(sentence?.words) ? sentence.words : [];
  if (wordsList.length > 0) {
    return wordsList.some((wordObj) => {
      const wordStr = normalizeText(wordObj?.word || '')
        .toLowerCase()
        .replace(/^[.,!?;:«»"']+|[.,!?;:«»"']+$/g, '');
      return wordStr === normalizedTarget;
    });
  }
  const rawWords = String(sentence?.sentence || '')
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^[.,!?;:«»"']+|[.,!?;:«»"']+$/g, ''));
  return rawWords.includes(normalizedTarget);
}

function selectBalancedSentencesByWord(candidateSentences, validWords, requestedCount, strict = false) {
  const normalizedWords = Array.from(
    new Set(
      (validWords || [])
        .map((w) => normalizeText(w).toLowerCase().replace(/^[.,!?;:«»"']+|[.,!?;:«»"']+$/g, ''))
        .filter(Boolean)
    )
  );

  const poolByWord = new Map();
  for (const word of normalizedWords) {
    const eligible = candidateSentences.filter((sentence) => sentenceContainsWord(sentence, word));
    if (eligible.length > 0) {
      poolByWord.set(word, eligible);
    }
  }

  const missingWords = normalizedWords.filter((w) => !poolByWord.has(w));

  if (poolByWord.size === 0) {
    return {
      selectedSentences: [],
      availableWords: [],
      missingWords,
      totalAvailable: 0,
      strictErrors: strict ? ['Aucune phrase trouvée pour les homophones spécifiés'] : [],
    };
  }

  const availableWords = normalizedWords.filter((w) => poolByWord.has(w));
  const selectedSentences = [];
  const usedIds = new Set();

  // Pour chaque mot, préparer une file de phrases ordonnée par compteur croissant
  // avec un léger mélange aléatoire pour départager les égalités
  const queuesByWord = new Map();
  for (const word of availableWords) {
    const pool = poolByWord.get(word);
    const sorted = [...pool].sort((a, b) => {
      const countDiff = (Number(a.compteur) || 0) - (Number(b.compteur) || 0);
      if (countDiff !== 0) return countDiff;
      return Math.random() - 0.5;
    });
    queuesByWord.set(word, sorted);
  }

  // Étape 1 : Garantir au moins une phrase pour chaque homophone demandé disponible
  for (const word of availableWords) {
    if (selectedSentences.length >= requestedCount) {
      break;
    }
    const queue = queuesByWord.get(word);
    const index = queue.findIndex((sentence) => !usedIds.has(sentence.id));
    if (index !== -1) {
      const [sentence] = queue.splice(index, 1);
      usedIds.add(sentence.id);
      selectedSentences.push({
        ...sentence,
        targetWord: word,
        targetSound: word,
      });
    }
  }

  // Étape 2 : Compléter jusqu'à requestedCount en alternant équitablement entre les homophones (round-robin)
  let wordCursor = 0;
  let consecutiveMisses = 0;
  while (selectedSentences.length < requestedCount && consecutiveMisses < availableWords.length) {
    const word = availableWords[wordCursor % availableWords.length];
    const queue = queuesByWord.get(word);
    const index = queue.findIndex((sentence) => !usedIds.has(sentence.id));

    if (index !== -1) {
      const [sentence] = queue.splice(index, 1);
      usedIds.add(sentence.id);
      selectedSentences.push({
        ...sentence,
        targetWord: word,
        targetSound: word,
      });
      consecutiveMisses = 0;
    } else {
      consecutiveMisses += 1;
    }

    wordCursor += 1;
  }

  // Étape 3 : Si on n'a toujours pas atteint requestedCount, chercher parmi les phrases restantes
  if (selectedSentences.length < requestedCount) {
    for (const word of availableWords) {
      const queue = queuesByWord.get(word);
      while (queue.length > 0 && selectedSentences.length < requestedCount) {
        const sentence = queue.shift();
        if (!usedIds.has(sentence.id)) {
          usedIds.add(sentence.id);
          selectedSentences.push({
            ...sentence,
            targetWord: word,
            targetSound: word,
          });
        }
      }
    }
  }

  const strictErrors = [];
  if (strict) {
    if (missingWords.length > 0) {
      strictErrors.push(
        `aucune phrase trouvée pour le ou les homophones suivants : ${missingWords.map((w) => `« ${w} »`).join(', ')}`
      );
    }
    if (selectedSentences.length < requestedCount) {
      strictErrors.push(
        `${requestedCount} phrase${requestedCount > 1 ? 's' : ''} demandée${requestedCount > 1 ? 's' : ''}, mais seulement ${selectedSentences.length} disponible${selectedSentences.length > 1 ? 's' : ''}`
      );
    }
  }

  const finalSentences = [...selectedSentences].sort(() => Math.random() - 0.5);
  const totalAvailable = Array.from(poolByWord.values()).reduce((sum, list) => sum + list.length, 0);

  return {
    selectedSentences: finalSentences,
    availableWords,
    missingWords,
    totalAvailable,
    strictErrors,
  };
}

router.get('/sentences-by-word', async (req, res) => {
  try {
    const wordsParam = req.query?.words || req.query?.mots || '';
    const rawStrictParam = req.query?.strict ?? req.query?.strictConstraints ?? req.query?.strictMode;
    const isStrict = rawStrictParam === 'true' || rawStrictParam === '1' || rawStrictParam === true;
    const requestedCountParam = Number(req.query?.count) || 10;
    const requestedCount = Math.min(Math.max(Math.round(requestedCountParam), 1), 50);

    if (!wordsParam) {
      return res.status(400).json({ error: 'Les mots doivent être spécifiés (paramètre words)' });
    }

    const words = Array.isArray(wordsParam)
      ? wordsParam.map((w) => normalizeText(w).toLowerCase()).filter(Boolean)
      : String(wordsParam).toLowerCase().split(',').map((w) => normalizeText(w).trim()).filter(Boolean);

    if (words.length === 0) {
      return res.status(400).json({ error: 'Aucun mot valide fourni' });
    }

    const rawLevel = normalizeText(req.query?.level).toUpperCase();
    const rawTheme = normalizeText(req.query?.theme).toLowerCase();
    const where = [];
    const params = [];
    if (rawLevel) {
      where.push('UPPER(level) = ?');
      params.push(rawLevel);
    }
    if (rawTheme) {
      where.push('LOWER(theme) LIKE ?');
      params.push(`%${rawTheme}%`);
    }
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const rows = await allAsync(
      `SELECT id, sentence, level, theme, provider, model, payload, compteur, created_at
       FROM generated_sentences
       ${whereClause}
       ORDER BY COALESCE(compteur, 0) ASC, id DESC`,
      params
    );
    const candidateSentences = rows.map((row) => buildGeneratedSentenceFromRow(row));

    const { selectedSentences, missingWords, totalAvailable, strictErrors } = selectBalancedSentencesByWord(
      candidateSentences,
      words,
      requestedCount,
      isStrict
    );

    if (isStrict && strictErrors.length > 0) {
      return res.status(400).json({
        error: `Mode strict : ${strictErrors.join(' ; ')}.`,
        missingWords,
        requestedCount,
        availableCount: selectedSentences.length,
      });
    }

    if (selectedSentences.length === 0) {
      return res.status(404).json({
        error: 'Aucune phrase contenant ces homophones n\'a été trouvée',
      });
    }

    // Mettre à jour le compteur pour chaque phrase sélectionnée
    for (const sentence of selectedSentences) {
      await runAsync(
        'UPDATE generated_sentences SET compteur = COALESCE(compteur, 0) + 1 WHERE id = ?',
        [sentence.id]
      );
      sentence.compteur = Number(sentence.compteur || 0) + 1;
    }

    return res.json({
      requestedCount,
      returnedCount: selectedSentences.length,
      totalAvailable,
      missingWords,
      sentences: selectedSentences,
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors de la récupération des phrases contenant les mots spécifiés',
    });
  }
});

router.get('/generated-sentences/next', async (req, res) => {
  try {
    const level = normalizeText(req.query?.level).toUpperCase();
    const theme = normalizeText(req.query?.theme);

    if (level && !ALLOWED_LEVELS.has(level)) {
      return res.status(400).json({ error: 'Le niveau doit être CE1 ou CE2' });
    }

    const row = await getLeastUsedSentence(level, theme);
    if (!row) {
      return res.status(404).json({ error: 'Aucune phrase générée n\'est disponible dans la base.' });
    }

    await runAsync(
      'UPDATE generated_sentences SET compteur = COALESCE(compteur, 0) + 1 WHERE id = ?',
      [row.id]
    );

    const payload = parseJsonSafely(row.payload);
    const sentence = payload && typeof payload === 'object'
      ? payload
      : {
        sentence: row.sentence,
        level: row.level || level || 'CE1',
        theme: row.theme || theme || 'libre',
        provider: row.provider || '',
        model: row.model || '',
        words: [],
      };

    return res.json({
      sentence: {
        ...sentence,
        id: row.id,
        compteur: Number(row.compteur || 0) + 1,
        createdAt: row.created_at || null,
      },
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors de la récupération de la phrase en base',
    });
  }
});

router.post('/generated-sentences/import', async (req, res) => {
  try {
    const input = typeof req.body?.json === 'string'
      ? parseJsonSafely(req.body.json)
      : req.body;

    if (!input) {
      return res.status(400).json({
        error: 'Le fichier JSON est vide ou invalide',
      });
    }

    const rawSentences = Array.isArray(input)
      ? input
      : Array.isArray(input?.sentences)
        ? input.sentences
        : [];

    if (rawSentences.length === 0) {
      return res.status(400).json({
        error: 'Aucune phrase à importer n\'a été trouvée dans le JSON',
      });
    }

    const normalizedSentences = rawSentences.map((entry, index) =>
      normalizeImportedGeneratedSentenceEntry(entry, index)
    );

    const { insertedSentences, skippedDuplicates } = await storeImportedGeneratedSentences(normalizedSentences);

    return res.json({
      received: rawSentences.length,
      imported: insertedSentences.length,
      skippedDuplicates,
    });
  } catch (err) {
    return res.status(400).json({
      error: err.message || 'Erreur lors de l\'import JSON des phrases générées',
    });
  }
});

router.post('/generated-sentences/reset-counters', async (req, res) => {
  try {
    const { where, params } = buildGeneratedSentenceFilters(req.query);
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const result = await runAsync(
      `UPDATE generated_sentences SET compteur = 0 ${whereClause}`,
      params
    );

    return res.json({ reset: result.changes || 0 });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors de la réinitialisation des compteurs',
    });
  }
});

function buildVerbEnrichmentPrompt(batchItems) {
  return [
    "Rôle : assistant linguiste et enseignant de français en école élémentaire (cycles 2 et 3).",
    "Tâche : pour chaque verbe listé dans chaque phrase ci-dessous, détermine son temps grammatical et son infinitif.",
    "Règles strictes :",
    "1. Valeurs autorisées pour 'temps' : 'présent', 'imparfait', 'futur simple', 'passé composé', 'infinitif', 'passé simple', 'autre'.",
    "2. L'infinitif doit être le verbe à l'infinitif en minuscules (ex: 'manger', 'dormir', 'être', 'avoir', 'finir').",
    "3. Réponds uniquement avec un objet JSON valide, sans Markdown, contenant la clé 'sentences'.",
    'Format attendu : {"sentences":[{"id":12,"verbs":[{"position":2,"temps":"présent","infinitif":"dormir"}]}]}',
    "Données à analyser :",
    JSON.stringify(
      batchItems.map((item) => ({
        id: item.id,
        sentence: item.sentence,
        verbs: item.verbs.map((v) => ({ position: v.position, word: v.word })),
      }))
    ),
  ].join("\n");
}

async function enrichVerbTensesForBatch(batchItems, providerId) {
  const providerSetup = getProviderSetup(providerId);
  if (!providerSetup.apiKey) {
    throw new Error(`La clé API pour ${providerSetup.label} n'est pas configurée`);
  }

  const prompt = buildVerbEnrichmentPrompt(batchItems);
  const outputTokenLimit = Math.min(Math.max(batchItems.length * 80, 400), 4000);

  let rawContent = "";
  if (providerId === "gemini") {
    rawContent = await requestGeminiCompletion(providerSetup, prompt, outputTokenLimit);
  } else if (providerId === "mistral") {
    const completion = await requestOpenAiLikeCompletion(
      providerSetup,
      prompt,
      "https://api.mistral.ai/v1/chat/completions",
      outputTokenLimit
    );
    rawContent = completion.content;
  } else {
    const completion = await requestOpenAiLikeCompletion(
      providerSetup,
      prompt,
      "https://api.openai.com/v1/chat/completions",
      outputTokenLimit
    );
    rawContent = completion.content;
  }

  const parsed = extractFirstJsonObject(rawContent);
  const rawResults = Array.isArray(parsed?.sentences)
    ? parsed.sentences
    : Array.isArray(parsed)
      ? parsed
      : [];

  return rawResults;
}

async function processVerbEnrichment({ providerId = "gemini", batchSize = 20, limit = 0, onProgress = null } = {}) {
  const effectiveProvider = PROVIDERS[providerId] ? providerId : "gemini";
  const effectiveBatchSize = Math.min(Math.max(Number(batchSize) || 20, 1), 30);
  const effectiveLimit = Math.max(Number(limit) || 0, 0);

  const rows = await allAsync(
    `SELECT id, sentence, level, theme, provider, model, payload, compteur, created_at
     FROM generated_sentences
     ORDER BY id ASC`
  );

  const candidateItems = [];

  for (const row of rows) {
    const parsedPayload = parseJsonSafely(row.payload);
    const words = Array.isArray(parsedPayload?.words) ? parsedPayload.words : [];
    const missingVerbTenses = words.filter((w) => {
      const nature = normalizeNature(w?.nature);
      return (nature === "verbe" || /\bverbe\b/.test(nature)) && !nature.includes("adverbe") && !w.temps;
    });

    if (missingVerbTenses.length > 0) {
      candidateItems.push({
        id: row.id,
        sentence: row.sentence,
        payload: parsedPayload,
        verbs: missingVerbTenses.map((w) => ({ position: w.position, word: w.word })),
      });
    }
  }

  if (candidateItems.length === 0) {
    return {
      totalFound: 0,
      processedSentences: 0,
      enrichedSentences: 0,
      remainingCount: 0,
      errors: [],
      message: "Toutes les phrases contenant des verbes ont déjà leur temps enregistré.",
    };
  }

  const itemsToProcess = effectiveLimit > 0
    ? candidateItems.slice(0, effectiveLimit)
    : candidateItems;

  let enrichedSentences = 0;
  const errors = [];

  for (let i = 0; i < itemsToProcess.length; i += effectiveBatchSize) {
    const batch = itemsToProcess.slice(i, i + effectiveBatchSize);

    try {
      const analysisResults = await enrichVerbTensesForBatch(batch, effectiveProvider);

      for (const result of analysisResults) {
        const item = batch.find((b) => Number(b.id) === Number(result?.id));
        if (!item || !Array.isArray(result?.verbs)) continue;

        let hasChange = false;
        const updatedWords = (item.payload.words || []).map((w) => {
          const matchingVerb = result.verbs.find((v) => Number(v.position) === Number(w.position));
          if (matchingVerb && matchingVerb.temps) {
            hasChange = true;
            const updated = {
              ...w,
              temps: normalizeText(matchingVerb.temps).toLowerCase(),
            };
            if (matchingVerb.infinitif) {
              updated.infinitif = normalizeText(matchingVerb.infinitif).toLowerCase();
            }
            return updated;
          }
          return w;
        });

        if (hasChange) {
          const updatedPayload = {
            ...item.payload,
            words: updatedWords,
          };
          await runAsync(
            `UPDATE generated_sentences SET payload = ? WHERE id = ?`,
            [JSON.stringify(updatedPayload), item.id]
          );
          enrichedSentences += 1;
        }
      }

      if (typeof onProgress === "function") {
        onProgress({
          processed: Math.min(i + batch.length, itemsToProcess.length),
          total: itemsToProcess.length,
          enriched: enrichedSentences,
        });
      }
    } catch (err) {
      errors.push({
        batchIndex: Math.floor(i / effectiveBatchSize) + 1,
        message: err.message,
      });
    }
  }

  const remainingCount = Math.max(0, candidateItems.length - enrichedSentences);

  return {
    totalFound: candidateItems.length,
    processedSentences: itemsToProcess.length,
    enrichedSentences,
    remainingCount,
    errors,
    message: `${enrichedSentences} phrase(s) enrichie(s) avec succès.`,
  };
}

router.post('/generated-sentences/enrich-verbs', async (req, res) => {
  try {
    const providerId = normalizeText(req.body?.provider || 'gemini').toLowerCase();
    const batchSize = Number(req.body?.batchSize) || 20;
    const limit = Number(req.body?.limit) || 0;

    const result = await processVerbEnrichment({ providerId, batchSize, limit });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({
      error: err.message || "Erreur lors de l'enrichissement des temps des verbes",
    });
  }
});

router.post('/enrich-verb-tenses', async (req, res) => {
  try {
    const providerId = normalizeText(req.body?.provider || 'gemini').toLowerCase();
    const batchSize = Number(req.body?.batchSize) || 20;
    const limit = Number(req.body?.limit) || 0;

    const result = await processVerbEnrichment({ providerId, batchSize, limit });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({
      error: err.message || "Erreur lors de l'enrichissement des temps des verbes",
    });
  }
});

router.delete('/generated-sentences/:id', async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return next();
    }
    const sentenceId = Number(req.params.id);
    if (Number.isNaN(sentenceId)) {
      return res.status(400).json({ error: 'Identifiant de phrase invalide' });
    }

    const result = await runAsync('DELETE FROM generated_sentences WHERE id = ?', [sentenceId]);
    if (!result.changes) {
      return res.status(404).json({ error: 'Phrase non trouvée' });
    }

    return res.json({ deleted: result.changes });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors de la suppression de la phrase',
    });
  }
});

router.delete('/generated-sentences', async (req, res) => {
  try {
    const { where, params } = buildGeneratedSentenceFilters(req.query);
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const result = await runAsync(
      `DELETE FROM generated_sentences ${whereClause}`,
      params
    );

    return res.json({ deleted: result.changes || 0 });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors de la suppression des phrases générées',
    });
  }
});

router.post('/generate-sentence', async (req, res) => {
  try {
    const providerId = normalizeText(req.body?.provider, 'openai').toLowerCase();
    const level = normalizeText(req.body?.level, 'CE1').toUpperCase();
    const theme = normalizeText(req.body?.theme, 'vie quotidienne');
    const customInstruction = normalizeText(req.body?.customInstruction);
    const parsedMaxWords = Number(req.body?.maxWords);
    const maxWords = Number.isNaN(parsedMaxWords)
      ? 6
      : Math.min(Math.max(Math.round(parsedMaxWords), 3), 10);
    const parsedPhraseCount = Number(req.body?.phraseCount);
    const phraseCount = Number.isNaN(parsedPhraseCount)
      ? 1
      : Math.min(Math.max(Math.round(parsedPhraseCount), 1), 12);

    if (!PROVIDERS[providerId]) {
      return res.status(400).json({ error: 'Fournisseur IA non pris en charge' });
    }

    if (!ALLOWED_LEVELS.has(level)) {
      return res.status(400).json({ error: 'Le niveau doit être CE1 ou CE2' });
    }

    const providerSetup = getProviderSetup(providerId);
    if (!providerSetup.apiKey) {
      return res.status(400).json({
        error: `La clé API ${providerSetup.apiKeyEnv} est absente sur le backend`,
      });
    }

    const prompt = buildSentencePrompt({
      level,
      theme,
      maxWords,
      customInstruction,
      phraseCount,
    });
    const outputTokenLimit = estimateOutputTokenLimit(phraseCount, maxWords);

    let rawContent = '';
    let finishReason = '';
    let usage = null;

    if (providerId === 'gemini') {
      rawContent = await requestGeminiCompletion(providerSetup, prompt, outputTokenLimit);
    } else if (providerId === 'mistral') {
      const completion = await requestOpenAiLikeCompletion(
        providerSetup,
        prompt,
        'https://api.mistral.ai/v1/chat/completions',
        outputTokenLimit
      );
      rawContent = completion.content;
      finishReason = completion.finishReason;
      usage = completion.usage;
    } else {
      const completion = await requestOpenAiLikeCompletion(
        providerSetup,
        prompt,
        'https://api.openai.com/v1/chat/completions',
        outputTokenLimit
      );
      rawContent = completion.content;
      finishReason = completion.finishReason;
      usage = completion.usage;
    }

    if (finishReason && finishReason !== 'stop') {
      console.warn('[AI][generate-sentence] Réponse potentiellement tronquée', {
        provider: providerId,
        model: providerSetup.model,
        finishReason,
        outputTokenLimit,
        usage,
        rawLength: rawContent.length,
      });
    }

    let normalizedSentences = [];

    try {
      const parsedPayload = extractFirstJsonObject(rawContent);
      normalizedSentences = normalizeGeneratedPayloadList(
        parsedPayload,
        {
          level,
          theme,
          provider: providerId,
          model: providerSetup.model,
        },
        phraseCount
      );
    } catch (err) {
      console.error('[AI][generate-sentence] Échec d\'analyse de la réponse fournisseur', {
        provider: providerId,
        model: providerSetup.model,
        finishReason,
        outputTokenLimit,
        usage,
        rawLength: rawContent.length,
        rawPreview: String(rawContent || '').slice(0, 1200),
      });

      const debugDetails = [
        `Fournisseur : ${providerId}`,
        `Modèle : ${providerSetup.model}`,
        `finish_reason : ${finishReason || 'indisponible'}`,
        `max_tokens demandé : ${outputTokenLimit}`,
        `Longueur brute : ${rawContent.length} caractères`,
        usage ? `Usage : ${JSON.stringify(usage, null, 2)}` : '',
        '',
        'Contenu brut retourné :',
        rawContent,
      ]
        .filter(Boolean)
        .join('\n');

      throw createProviderError(
        err.message || 'Erreur lors de l\'analyse de la réponse du fournisseur IA',
        debugDetails
      );
    }

    const storedSentences = await storeGeneratedSentences(normalizedSentences);

    return res.json({
      result: {
        requestedCount: phraseCount,
        generatedCount: storedSentences.length,
        importedCount: storedSentences.length,
        sentences: storedSentences,
      },
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors de la génération de la phrase par IA',
      providerContent: normalizeText(err.providerContent),
    });
  }
});

router.post('/debug-tokenization', (req, res) => {
  try {
    const sentence = normalizeText(req.body?.sentence);

    if (!sentence) {
      return res.status(400).json({
        error: 'La phrase est obligatoire pour tester le découpage',
      });
    }

    const preview = buildTokenizationPreview(sentence);
    if (preview.length === 0) {
      return res.status(400).json({
        error: 'Aucun token exploitable n\'a été détecté dans la phrase fournie',
      });
    }

    return res.json({
      sentence,
      tokenCount: preview.length,
      words: preview,
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Erreur lors de l\'analyse de la phrase',
    });
  }
});

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { buildClozeSentence } = require("./vocabulary");

const vocabDataDir = process.env.DB_PATH
  ? path.dirname(process.env.DB_PATH)
  : path.join(__dirname, "..", "data");
const vocabImagesDir = path.join(vocabDataDir, "vocabulary-images");

if (!fs.existsSync(vocabImagesDir)) {
  fs.mkdirSync(vocabImagesDir, { recursive: true });
}

function buildVocabularyGenerationPrompt({ words, level, theme, targetField }) {
  const cleanLevel = ALLOWED_LEVELS.has(String(level || "").toUpperCase())
    ? String(level).toUpperCase()
    : "CE1";
  const cleanTheme = normalizeText(theme);
  const wordsList = Array.isArray(words) ? words.join(", ") : String(words || "");

  return [
    "Rôle : enseignant de français expert en pédagogie du vocabulaire pour l'école élémentaire (CE1/CE2).",
    `Niveau cible : ${cleanLevel}.`,
    cleanTheme
      ? `Thème de la séquence : "${cleanTheme}" (oriente le contexte des phrases et le champ lexical des intrus selon ce thème).`
      : "Aucun thème imposé : déduis le contexte le plus naturel et concret pour chaque mot.",
    `Liste des mots à préparer : ${wordsList}.`,
    targetField ? `Champ principalement ciblé pour la régénération : ${targetField}.` : "",
    "Pour CHAQUE mot de la liste, produis :",
    '1. "word" : le mot exact demandé.',
    '2. "nature" : sa nature grammaticale simple ("nom commun", "verbe", "adjectif qualificatif", "adverbe").',
    '3. "definition" : une définition courte, limpide et concrète adaptée à un enfant de 7-8 ans, SANS utiliser le mot cible ni un mot de la même famille.',
    '4. "sentence1_full" : une première phrase complète, simple et vivante utilisant exactement ce mot en contexte.',
    '5. "sentence2_full" : une deuxième phrase complète (dans une situation différente) utilisant exactement ce mot en contexte.',
    '6. "distractors" : un tableau de 2 mots intrus qui ont OBLIGATOIREMENT la même nature grammaticale et appartiennent au même champ lexical / thème, mais dont le sens ne convient pas dans les phrases. Un intrus ne doit jamais être le mot cible lui-même.',
    '7. "imagePrompt" : une description courte en français pour illustrer ce mot (style illustration jeunesse colorée, claire, sans texte écrit dans l\'image).',
    "Réponds uniquement avec un objet JSON valide, sans Markdown.",
    'Format exact attendu : {"items":[{"word":"rusé","nature":"adjectif qualificatif","definition":"Qui utilise des astuces malines pour arriver à ses fins.","sentence1_full":"Le renard est un animal très rusé.","sentence2_full":"Ce petit garçon est rusé quand il joue à cache-cache.","distractors":["courageux","timide"],"imagePrompt":"Un renard souriant à l\'air malicieux dans une forêt colorée, illustration livre jeunesse sans texte."}]}',
  ]
    .filter(Boolean)
    .join("\n");
}

async function storeVocabularySentenceInPool({ sentence, word, nature, level, theme, provider, model }) {
  const cleanSentence = normalizeText(sentence);
  if (!cleanSentence || cleanSentence.includes("_____")) {
    return null;
  }

  const tokens = cleanSentence.match(/\p{L}+(?:['’\-]\p{L}+)*|\p{N}+|[^\s]/gu) || [];
  const words = tokens.map((token, idx) => {
    const isPunct = !/[\p{L}\p{N}]/u.test(token);
    const isTarget =
      !isPunct &&
      word &&
      token.toLowerCase() === String(word).trim().toLowerCase();
    return {
      position: idx + 1,
      word: token,
      nature: isPunct ? "ponctuation" : isTarget && nature ? nature : "à préciser",
      category: isPunct ? "ponctuation" : "mot variable",
    };
  });

  const cleanTheme = normalizeText(theme, "vocabulaire");
  const payloadObj = {
    sentence: cleanSentence,
    level,
    theme: cleanTheme,
    provider,
    model,
    words,
  };

  const insertRes = await runAsync(
    `INSERT INTO generated_sentences (sentence, level, theme, provider, model, payload, compteur, type)
     VALUES (?, ?, ?, ?, ?, ?, 0, 'vocabulaire')`,
    [cleanSentence, level, cleanTheme, provider, model, JSON.stringify(payloadObj)]
  );

  return insertRes.lastID;
}

router.post("/vocabulary/generate", async (req, res) => {
  try {
    const providerId = normalizeText(req.body?.provider, "gemini").toLowerCase();
    const level = normalizeText(req.body?.level, "CE1").toUpperCase();
    const theme = normalizeText(req.body?.theme, "");
    const targetField = normalizeText(req.body?.targetField, "");
    const skipStoreSentences = Boolean(req.body?.skipStoreSentences);

    const rawWords = req.body?.words;
    const wordsList = Array.isArray(rawWords)
      ? rawWords.map((w) => normalizeText(w)).filter(Boolean)
      : String(rawWords || "")
        .split(/[,;\n]+/)
        .map((w) => normalizeText(w))
        .filter(Boolean);

    if (wordsList.length === 0) {
      return res.status(400).json({ error: "Veuillez fournir au moins un mot à générer." });
    }

    if (!ALLOWED_LEVELS.has(level)) {
      return res.status(400).json({ error: "Le niveau doit être CE1 ou CE2." });
    }

    // Choisir le provider demandé ou basculer sur le premier provider configuré
    let resolvedProviderId = PROVIDERS[providerId] ? providerId : "gemini";
    let providerSetup = getProviderSetup(resolvedProviderId);
    if (!providerSetup.apiKey) {
      const configuredAlt = Object.keys(PROVIDERS).find((id) => Boolean(getProviderSetup(id).apiKey));
      if (configuredAlt) {
        resolvedProviderId = configuredAlt;
        providerSetup = getProviderSetup(configuredAlt);
      } else {
        return res.status(400).json({
          error: `Aucun fournisseur IA n'est configuré (clé ${providerSetup.apiKeyEnv} absente).`,
        });
      }
    }

    const prompt = buildVocabularyGenerationPrompt({
      words: wordsList,
      level,
      theme,
      targetField,
    });
    const outputTokenLimit = Math.min(Math.max(wordsList.length * 450, 900), 6000);

    let rawContent = "";
    if (resolvedProviderId === "gemini") {
      rawContent = await requestGeminiCompletion(providerSetup, prompt, outputTokenLimit);
    } else if (resolvedProviderId === "mistral") {
      const completion = await requestOpenAiLikeCompletion(
        providerSetup,
        prompt,
        "https://api.mistral.ai/v1/chat/completions",
        outputTokenLimit
      );
      rawContent = completion.content;
    } else {
      const completion = await requestOpenAiLikeCompletion(
        providerSetup,
        prompt,
        "https://api.openai.com/v1/chat/completions",
        outputTokenLimit
      );
      rawContent = completion.content;
    }

    const parsedPayload = extractFirstJsonObject(rawContent);
    const rawItems = Array.isArray(parsedPayload?.items)
      ? parsedPayload.items
      : Array.isArray(parsedPayload?.words)
        ? parsedPayload.words
        : [];

    if (rawItems.length === 0) {
      throw createProviderError(
        "Le fournisseur IA n'a renvoyé aucun mot exploitable.",
        rawContent
      );
    }

    const enrichedItems = [];
    for (let idx = 0; idx < rawItems.length; idx += 1) {
      const item = rawItems[idx] || {};
      const wordText = normalizeText(item.word || wordsList[idx] || "");
      if (!wordText) continue;

      const nature = normalizeText(item.nature, "nom commun");
      const definition = normalizeText(item.definition);
      const sentence1Full = normalizeText(item.sentence1_full || item.sentence1);
      const sentence2Full = normalizeText(item.sentence2_full || item.sentence2);
      const sentence1Cloze = normalizeText(item.sentence1_cloze) || buildClozeSentence(sentence1Full, wordText);
      const sentence2Cloze = normalizeText(item.sentence2_cloze) || buildClozeSentence(sentence2Full, wordText);
      const distractors = Array.isArray(item.distractors)
        ? item.distractors
          .map((d) => normalizeText(d))
          .filter((d) => Boolean(d) && d.toLowerCase() !== wordText.toLowerCase())
          .slice(0, 2)
        : [];
      const imagePrompt = normalizeText(
        item.imagePrompt || item.image_prompt,
        `Illustration enfantine colorée représentant « ${wordText} », style livre jeunesse sans texte.`
      );

      let sentence1Id = null;
      let sentence2Id = null;

      if (!skipStoreSentences) {
        if (sentence1Full) {
          sentence1Id = await storeVocabularySentenceInPool({
            sentence: sentence1Full,
            word: wordText,
            nature,
            level,
            theme,
            provider: resolvedProviderId,
            model: providerSetup.model,
          });
        }
        if (sentence2Full) {
          sentence2Id = await storeVocabularySentenceInPool({
            sentence: sentence2Full,
            word: wordText,
            nature,
            level,
            theme,
            provider: resolvedProviderId,
            model: providerSetup.model,
          });
        }
      }

      enrichedItems.push({
        word: wordText,
        nature,
        definition,
        sentence1_full: sentence1Full,
        sentence1_cloze: sentence1Cloze,
        sentence1_id: sentence1Id,
        sentence2_full: sentence2Full,
        sentence2_cloze: sentence2Cloze,
        sentence2_id: sentence2Id,
        distractors: distractors.length >= 2 ? distractors : [...distractors, "autre", "possible"].slice(0, 2),
        image_prompt: imagePrompt,
        imagePrompt,
        position: idx + 1,
      });
    }

    return res.json({
      provider: resolvedProviderId,
      model: providerSetup.model,
      level,
      theme,
      items: enrichedItems,
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || "Erreur lors de la génération IA du vocabulaire.",
      providerContent: normalizeText(err.providerContent),
    });
  }
});

function generateIllustratedSvgCard({ word, prompt }) {
  const safeWord = String(word || "Mot").replace(/[<>&"']/g, "");
  const safePrompt = String(prompt || "")
    .replace(new RegExp(safeWord, "gi"), "•••")
    .slice(0, 75)
    .replace(/[<>&"']/g, "");
  const palettes = [
    ["#fef3c7", "#f59e0b", "#78350f"],
    ["#e0f2fe", "#0284c7", "#0c4a6e"],
    ["#dcfce7", "#16a34a", "#14532d"],
    ["#f3e8ff", "#9333ea", "#581c87"],
    ["#ffe4e6", "#e11d48", "#881337"],
  ];
  const hash = Array.from(safeWord).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const [bg, accent, textDark] = palettes[hash % palettes.length];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280" width="400" height="280">
    <defs>
      <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg}" />
        <stop offset="100%" stop-color="#ffffff" />
      </linearGradient>
    </defs>
    <rect width="400" height="280" rx="24" fill="url(#bgGrad)" stroke="${accent}" stroke-width="4"/>
    <circle cx="80" cy="65" r="26" fill="#fde047" fill-opacity="0.85" />
    <path d="M 30 230 Q 120 175 210 220 T 370 210 L 370 260 L 30 260 Z" fill="${accent}" fill-opacity="0.18" />
    <circle cx="200" cy="122" r="56" fill="#ffffff" fill-opacity="0.9" stroke="${accent}" stroke-width="3"/>
    <text x="200" y="138" text-anchor="middle" font-family="Arial, sans-serif" font-size="44" font-weight="bold" fill="${accent}">
      🎨
    </text>
    <text x="200" y="238" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="${textDark}">
      ${safePrompt}
    </text>
  </svg>`;
}

function extractValidSvgFromText(rawText, forbiddenWord = "") {
  const text = String(rawText || "");
  const match = text.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;
  let svg = match[0].trim();
  if (!svg.includes('xmlns="http://www.w3.org/2000/svg"')) {
    svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  // Retirer toute balise script ou événement par sécurité
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*["'][^"']*["']/gi, "");
  // Masquer le mot cible s'il apparaissait dans une balise <text> pour ne pas trahir la réponse en mode Révision
  if (forbiddenWord && forbiddenWord.trim().length > 1) {
    const escaped = forbiddenWord.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    svg = svg.replace(new RegExp(escaped, "gi"), "");
  }
  return svg;
}

router.post("/vocabulary/image", async (req, res) => {
  try {
    const wordId = req.body?.wordId ? Number(req.body.wordId) : null;
    const word = normalizeText(req.body?.word, "Vocabulaire");
    const prompt = normalizeText(
      req.body?.prompt || req.body?.imagePrompt,
      `Illustration enfantine pour le mot ${word}, style livre jeunesse coloré sans texte.`
    );
    const providerId = normalizeText(req.body?.provider, "openai").toLowerCase();

    let savedRelativePath = null;
    let usedProvider = providerId;

    const openAiSetup = getProviderSetup("openai");
    const geminiSetup = getProviderSetup("gemini");

    // 1. Tenter OpenAI Images API si demandé ou disponible
    if ((providerId === "openai" || !geminiSetup.apiKey) && openAiSetup.apiKey) {
      try {
        const imgResp = await fetchWithTimeout(
          "https://api.openai.com/v1/images/generations",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${openAiSetup.apiKey}`,
            },
            body: JSON.stringify({
              model: "dall-e-3",
              prompt: `${prompt}. Style illustration pour enfants d'école primaire, doux, coloré, aucun texte dans l'image.`,
              n: 1,
              size: "1024x1024",
              response_format: "b64_json",
            }),
          },
          60000
        );

        if (imgResp.ok) {
          const imgData = await imgResp.json();
          const b64 = imgData?.data?.[0]?.b64_json;
          if (b64) {
            const fileName = `${crypto.randomUUID()}.png`;
            fs.writeFileSync(path.join(vocabImagesDir, fileName), b64, { encoding: "base64" });
            savedRelativePath = `vocabulary-images/${fileName}`;
            usedProvider = "openai";
          }
        }
      } catch (openAiErr) {
        console.warn("[AI][vocabulary/image] Repli après erreur OpenAI Images:", openAiErr.message);
      }
    }

    // 2. Tenter Gemini Image (generateContent sur gemini-2.5-flash-image / gemini-3.1-flash-lite-image, puis Imagen predict)
    if (!savedRelativePath && geminiSetup.apiKey) {
      const geminiImageModel =
        process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
      try {
        const geminiGenResp = await fetchWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${geminiImageModel}:generateContent?key=${geminiSetup.apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `${prompt}. Style illustration livre jeunesse pour enfants d'école primaire, coloré, sans aucun texte écrit dans l'image.`,
                    },
                  ],
                },
              ],
              generationConfig: {
                responseModalities: ["IMAGE"],
              },
            }),
          },
          60000
        );

        if (geminiGenResp.ok) {
          const geminiGenData = await geminiGenResp.json();
          const parts = geminiGenData?.candidates?.[0]?.content?.parts || [];
          const imagePart = parts.find((p) => p?.inlineData?.data);
          if (imagePart?.inlineData?.data) {
            const mime = String(imagePart.inlineData.mimeType || "image/png");
            const ext = mime.includes("jpeg") || mime.includes("jpg") ? "jpg" : mime.includes("webp") ? "webp" : "png";
            const fileName = `${crypto.randomUUID()}.${ext}`;
            fs.writeFileSync(
              path.join(vocabImagesDir, fileName),
              imagePart.inlineData.data,
              { encoding: "base64" }
            );
            savedRelativePath = `vocabulary-images/${fileName}`;
            usedProvider = "gemini";
          }
        }
      } catch (geminiGenErr) {
        console.warn("[AI][vocabulary/image] Repli après erreur Gemini Flash Image:", geminiGenErr.message);
      }

      if (!savedRelativePath) {
        try {
          const imagenModel = process.env.GEMINI_IMAGEN_MODEL || "imagen-3.0-generate-002";
          const geminiResp = await fetchWithTimeout(
            `https://generativelanguage.googleapis.com/v1beta/models/${imagenModel}:predict?key=${geminiSetup.apiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                instances: [
                  {
                    prompt: `${prompt}. Illustration pour enfants, sans texte.`,
                  },
                ],
                parameters: {
                  sampleCount: 1,
                },
              }),
            },
            60000
          );

          if (geminiResp.ok) {
            const geminiData = await geminiResp.json();
            const b64 = geminiData?.predictions?.[0]?.bytesBase64Encoded;
            if (b64) {
              const fileName = `${crypto.randomUUID()}.png`;
              fs.writeFileSync(path.join(vocabImagesDir, fileName), b64, { encoding: "base64" });
              savedRelativePath = `vocabulary-images/${fileName}`;
              usedProvider = "gemini";
            }
          }
        } catch (geminiErr) {
          console.warn("[AI][vocabulary/image] Repli après erreur Gemini Imagen:", geminiErr.message);
        }
      }
    }

    // 3. Si aucun modèle d'image matricielle (DALL-E / Imagen) n'est activé sur le compte,
    // demander au modèle LLM configuré (Gemini, OpenAI ou Mistral) de dessiner une vraie scène SVG colorée sans texte
    if (!savedRelativePath) {
      const llmCandidateIds = [
        providerId,
        "gemini",
        "openai",
        "mistral",
      ].filter((id, idx, arr) => PROVIDERS[id] && arr.indexOf(id) === idx);
      const activeLlmId = llmCandidateIds.find((id) => Boolean(getProviderSetup(id).apiKey));

      if (activeLlmId) {
        try {
          const llmSetup = getProviderSetup(activeLlmId);
          const svgPrompt = [
            "Tu es un illustrateur de livres jeunesse pour enfants de CE1/CE2.",
            `Génère uniquement un code SVG complet et valide (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280" width="400" height="280">...</svg>) qui illustre visuellement la scène suivante : "${prompt}".`,
            "Consignes strictes :",
            "- Utilise des formes vectorielles riches, expressives et colorées (personnages, animaux, nature, objets, décor doux).",
            `- INTERDICTION ABSOLUE d'écrire le mot "${word}" ou tout autre texte dans le SVG (aucune balise <text>) car l'image sert d'indice devinette.`,
            "- Réponds uniquement avec la balise <svg>...</svg> sans bloc Markdown.",
          ].join("\n");

          let svgRaw = "";
          if (activeLlmId === "gemini") {
            const completion = await requestGeminiCompletion(llmSetup, svgPrompt, 2200);
            svgRaw = completion.content;
          } else if (activeLlmId === "mistral") {
            const completion = await requestOpenAiLikeCompletion(
              llmSetup,
              svgPrompt,
              "https://api.mistral.ai/v1/chat/completions",
              2200
            );
            svgRaw = completion.content;
          } else {
            const completion = await requestOpenAiLikeCompletion(
              llmSetup,
              svgPrompt,
              "https://api.openai.com/v1/chat/completions",
              2200
            );
            svgRaw = completion.content;
          }

          const extractedSvg = extractValidSvgFromText(svgRaw, word);
          if (extractedSvg) {
            const fileName = `${crypto.randomUUID()}.svg`;
            fs.writeFileSync(path.join(vocabImagesDir, fileName), extractedSvg, {
              encoding: "utf-8",
            });
            savedRelativePath = `vocabulary-images/${fileName}`;
            usedProvider = `${activeLlmId}-svg`;
          }
        } catch (llmSvgErr) {
          console.warn("[AI][vocabulary/image] Repli après erreur génération SVG par LLM:", llmSvgErr.message);
        }
      }
    }

    // 4. Fallback SVG illustré local garantissant qu'une illustration propre est toujours créée dans vocabulary-images/
    if (!savedRelativePath) {
      const svgContent = generateIllustratedSvgCard({ word, prompt });
      const fileName = `${crypto.randomUUID()}.svg`;
      fs.writeFileSync(path.join(vocabImagesDir, fileName), svgContent, { encoding: "utf-8" });
      savedRelativePath = `vocabulary-images/${fileName}`;
      usedProvider = "svg-fallback";
    }

    if (wordId && !Number.isNaN(wordId)) {
      const existing = await getAsync("SELECT image_url FROM vocabulary_words WHERE id = ?", [wordId]);
      if (existing?.image_url && existing.image_url !== savedRelativePath) {
        const oldFile = path.basename(existing.image_url);
        const oldPath = path.join(vocabImagesDir, oldFile);
        if (fs.existsSync(oldPath)) {
          try {
            fs.unlinkSync(oldPath);
          } catch {
            // ignore
          }
        }
      }

      await runAsync(
        "UPDATE vocabulary_words SET image_url = ?, image_prompt = ? WHERE id = ?",
        [savedRelativePath, prompt, wordId]
      );
    }

    return res.json({
      imageUrl: savedRelativePath,
      prompt,
      provider: usedProvider,
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || "Erreur lors de la génération de l'image de vocabulaire.",
    });
  }
});

module.exports = router;
module.exports.buildVocabularyGenerationPrompt = buildVocabularyGenerationPrompt;
module.exports.processVerbEnrichment = processVerbEnrichment;
module.exports.normalizeGeneratedPayload = normalizeGeneratedPayload;
module.exports.buildSentencePrompt = buildSentencePrompt;
module.exports.buildGeneratedSentenceExportItem = buildGeneratedSentenceExportItem;
module.exports.selectBalancedSentencesByEnding = selectBalancedSentencesByEnding;
module.exports.sentenceContainsVerbWithEnding = sentenceContainsVerbWithEnding;
module.exports.sentenceContainsAnyWord = sentenceContainsAnyWord;
module.exports.sentenceContainsRequiredNatures = sentenceContainsRequiredNatures;
module.exports.getSentenceVerbsCount = getSentenceVerbsCount;
module.exports.normalizeEndingsFilter = normalizeEndingsFilter;
module.exports.normalizeWordsFilter = normalizeWordsFilter;
module.exports.normalizeRequiredNatureFilters = normalizeRequiredNatureFilters;
module.exports.selectBalancedSentencesByWord = selectBalancedSentencesByWord;
module.exports.sentenceContainsWord = sentenceContainsWord;

