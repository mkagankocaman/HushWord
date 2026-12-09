#!/usr/bin/env node
/**
 * HushWord - Mobile Web Asset Staging Script
 *
 * Zero-dependency ES module script that recreates dist/ and copies ONLY
 * runtime web assets required by Capacitor (webDir: "dist").
 * Prevents .git/, scripts/, AGENTS.md, package.json, and docs from being bundled.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");

const RUNTIME_FILES = [
  "index.html",
  "style.css",
  "app.js",
  "i18n.js",
  "cards_tr.js",
  "cards_en.js",
  "manifest.json",
  "sw.js",
];

const RUNTIME_DIRS = ["icons"];

function copyDirectoryClean(srcDir, destDir, copiedList) {
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    // Skip hidden system files (e.g., .DS_Store)
    if (entry.name.startsWith(".")) continue;

    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      copyDirectoryClean(srcPath, destPath, copiedList);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      copiedList.push(path.relative(DIST_DIR, destPath));
    }
  }
}

function buildMobileDist() {
  const missing = [];

  for (const file of RUNTIME_FILES) {
    const src = path.join(ROOT_DIR, file);
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) {
      missing.push(file);
    }
  }

  for (const dir of RUNTIME_DIRS) {
    const src = path.join(ROOT_DIR, dir);
    if (!fs.existsSync(src) || !fs.statSync(src).isDirectory()) {
      missing.push(`${dir}/`);
    }
  }

  if (missing.length > 0) {
    console.error("❌ Cannot build dist/: missing required runtime asset(s):");
    for (const item of missing) {
      console.error(`  - ${item}`);
    }
    process.exit(1);
  }

  // Recreate dist/ cleanly
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  const copiedFiles = [];

  for (const file of RUNTIME_FILES) {
    const src = path.join(ROOT_DIR, file);
    const dest = path.join(DIST_DIR, file);
    fs.copyFileSync(src, dest);
    copiedFiles.push(file);
  }

  for (const dir of RUNTIME_DIRS) {
    const src = path.join(ROOT_DIR, dir);
    const dest = path.join(DIST_DIR, dir);
    copyDirectoryClean(src, dest, copiedFiles);
  }

  console.log(`✅ Built mobile web bundle in dist/ (${copiedFiles.length} files):`);
  for (const relPath of copiedFiles) {
    console.log(`  - ${relPath}`);
  }
}

buildMobileDist();
