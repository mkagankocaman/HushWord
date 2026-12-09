#!/usr/bin/env node
/**
 * HushWord - Deck & Localization Validator
 *
 * Zero-dependency ES module script that validates:
 *  1. Card decks (cards_tr.js, cards_en.js): valid JS assigning window.HUSHWORD_CARDS
 *     to a non-empty array with sequential IDs (1..N), non-empty trimmed "word",
 *     exactly 5 non-empty trimmed "forbidden" strings, and zero duplicate target words.
 *  2. Localization dictionary (i18n.js): valid JS defining TRANSLATIONS with both
 *     "en" and "tr" locales having 100% identical key sets and matching value types.
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const DECKS = [
  { file: "cards_tr.js", locale: "tr-TR", label: "Turkish" },
  { file: "cards_en.js", locale: "en-US", label: "English" },
];

const errors = [];
const summaries = [];

function addError(scope, message) {
  errors.push(`[${scope}] ${message}`);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateDeck({ file, locale, label }) {
  const fullPath = path.join(ROOT_DIR, file);
  if (!fs.existsSync(fullPath)) {
    addError(file, `File not found at ${fullPath}`);
    return;
  }

  let source;
  try {
    source = fs.readFileSync(fullPath, "utf8");
  } catch (err) {
    addError(file, `Failed to read file: ${err.message}`);
    return;
  }

  const sandbox = { window: {} };
  try {
    vm.runInNewContext(source, sandbox, { filename: file });
  } catch (err) {
    addError(file, `Invalid JavaScript syntax or runtime error: ${err.message}`);
    return;
  }

  if ("TABOO_CARDS" in sandbox.window) {
    addError(file, "Found legacy global window.TABOO_CARDS; use window.HUSHWORD_CARDS instead.");
  }

  const cards = sandbox.window.HUSHWORD_CARDS;
  if (!Array.isArray(cards) || cards.length === 0) {
    addError(file, "window.HUSHWORD_CARDS must be assigned to a non-empty array.");
    return;
  }

  const seenWords = new Map();
  let deckErrorCount = 0;
  const recordDeckError = (msg) => {
    deckErrorCount++;
    addError(file, msg);
  };

  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const expectedId = i + 1;
    const ref = `Card #${expectedId} (index ${i})`;

    if (!isPlainObject(card)) {
      recordDeckError(`${ref}: entry must be a plain object.`);
      continue;
    }

    if ("kelime" in card || "yasakli_kelimeler" in card) {
      recordDeckError(`${ref}: uses legacy keys ("kelime"/"yasakli_kelimeler"); migrate to "word"/"forbidden".`);
    }

    if (!Number.isInteger(card.id) || card.id !== expectedId) {
      recordDeckError(`${ref}: expected sequential integer id ${expectedId}, got ${JSON.stringify(card.id)}.`);
    }

    if (typeof card.word !== "string" || card.word.trim().length === 0) {
      recordDeckError(`${ref}: "word" must be a non-empty string, got ${JSON.stringify(card.word)}.`);
    } else if (card.word !== card.word.trim()) {
      recordDeckError(`${ref}: "word" contains leading or trailing whitespace: ${JSON.stringify(card.word)}.`);
    } else {
      const normalized = card.word.toLocaleLowerCase(locale);
      if (seenWords.has(normalized)) {
        const first = seenWords.get(normalized);
        recordDeckError(
          `${ref}: duplicate target word ${JSON.stringify(card.word)} (first seen at Card #${first.id}: ${JSON.stringify(first.word)}).`
        );
      } else {
        seenWords.set(normalized, { id: expectedId, word: card.word });
      }
    }

    if (!Array.isArray(card.forbidden)) {
      recordDeckError(`${ref} (${card.word ?? "unknown"}): "forbidden" must be an array.`);
    } else if (card.forbidden.length !== 5) {
      recordDeckError(
        `${ref} (${card.word ?? "unknown"}): "forbidden" must have exactly 5 entries, got ${card.forbidden.length}.`
      );
    } else {
      for (let j = 0; j < card.forbidden.length; j++) {
        const forbiddenWord = card.forbidden[j];
        if (typeof forbiddenWord !== "string" || forbiddenWord.trim().length === 0) {
          recordDeckError(
            `${ref} (${card.word ?? "unknown"}): forbidden[${j}] must be a non-empty string, got ${JSON.stringify(forbiddenWord)}.`
          );
        } else if (forbiddenWord !== forbiddenWord.trim()) {
          recordDeckError(
            `${ref} (${card.word ?? "unknown"}): forbidden[${j}] has leading/trailing whitespace: ${JSON.stringify(forbiddenWord)}.`
          );
        }
      }
    }
  }

  if (deckErrorCount === 0) {
    summaries.push(`${file} (${label}): ${cards.length} valid cards (IDs 1..${cards.length}, 0 duplicates)`);
  }
}

function validateI18n() {
  const file = "i18n.js";
  const fullPath = path.join(ROOT_DIR, file);
  if (!fs.existsSync(fullPath)) {
    addError(file, `File not found at ${fullPath}`);
    return;
  }

  let source;
  try {
    source = fs.readFileSync(fullPath, "utf8");
  } catch (err) {
    addError(file, `Failed to read file: ${err.message}`);
    return;
  }

  const sandbox = { window: {} };
  try {
    const wrappedSource = `${source}\n;globalThis.__EXTRACTED_TRANSLATIONS__ = (typeof TRANSLATIONS !== "undefined" ? TRANSLATIONS : window.TRANSLATIONS);`;
    vm.runInNewContext(wrappedSource, sandbox, { filename: file });
  } catch (err) {
    addError(file, `Invalid JavaScript syntax or runtime error: ${err.message}`);
    return;
  }

  const translations = sandbox.__EXTRACTED_TRANSLATIONS__;
  if (!isPlainObject(translations)) {
    addError(file, "TRANSLATIONS must be defined as a plain object.");
    return;
  }

  const requiredLocales = ["en", "tr"];
  for (const loc of requiredLocales) {
    if (!isPlainObject(translations[loc])) {
      addError(file, `Missing or invalid locale dictionary: TRANSLATIONS.${loc}`);
    }
  }

  if (!isPlainObject(translations.en) || !isPlainObject(translations.tr)) {
    return;
  }

  const enKeys = new Set(Object.keys(translations.en));
  const trKeys = new Set(Object.keys(translations.tr));
  let i18nErrorCount = 0;
  const recordI18nError = (msg) => {
    i18nErrorCount++;
    addError(file, msg);
  };

  if (enKeys.size === 0) {
    recordI18nError("TRANSLATIONS.en has no keys.");
  }

  for (const key of enKeys) {
    if (!trKeys.has(key)) {
      recordI18nError(`Key "${key}" exists in "en" but is missing in "tr".`);
    }
  }

  for (const key of trKeys) {
    if (!enKeys.has(key)) {
      recordI18nError(`Key "${key}" exists in "tr" but is missing in "en".`);
    }
  }

  for (const key of enKeys) {
    if (!trKeys.has(key)) continue;
    const enVal = translations.en[key];
    const trVal = translations.tr[key];
    const enType = typeof enVal;
    const trType = typeof trVal;

    if (enType !== "string" && enType !== "function") {
      recordI18nError(`Key "${key}" in "en" has unsupported type "${enType}" (expected string or function).`);
    }
    if (trType !== "string" && trType !== "function") {
      recordI18nError(`Key "${key}" in "tr" has unsupported type "${trType}" (expected string or function).`);
    }
    if (enType !== trType) {
      recordI18nError(`Type mismatch for key "${key}": "en" is ${enType}, "tr" is ${trType}.`);
    }
    if (enType === "string" && enVal.trim().length === 0) {
      recordI18nError(`Key "${key}" in "en" is an empty string.`);
    }
    if (trType === "string" && trVal.trim().length === 0) {
      recordI18nError(`Key "${key}" in "tr" is an empty string.`);
    }
  }

  if (i18nErrorCount === 0) {
    summaries.push(`${file}: "en" and "tr" match with ${enKeys.size} keys (100% key & type parity)`);
  }
}

for (const deck of DECKS) {
  validateDeck(deck);
}
validateI18n();

if (errors.length > 0) {
  console.error(`\n❌ Validation failed with ${errors.length} error(s):\n`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  if (summaries.length > 0) {
    console.log("\nPassing checks:");
    for (const summary of summaries) {
      console.log(`  ✓ ${summary}`);
    }
  }
  process.exit(1);
}

console.log("\n✅ All HushWord deck and i18n checks passed:\n");
for (const summary of summaries) {
  console.log(`  ✓ ${summary}`);
}
process.exit(0);
