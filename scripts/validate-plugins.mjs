#!/usr/bin/env node
// Zero-dependency validator for the four Noteflix Study Loop platform packages:
// Claude Code, ChatGPT/Codex, Gemini CLI, and Antigravity.
// Usage: node scripts/validate-plugins.mjs

import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MCP_URL = "https://chatgpt.noteflix.com/mcp";
const PLUGIN_NAME = "noteflix-study-loop";

const ANTIGRAVITY_KEYS = [
  "name",
  "displayName",
  "version",
  "description",
  "logo",
  "suggestedPrompts",
  "author",
  "homepage",
];

// Files added for Gemini CLI and Antigravity parity. Copy rules apply to these.
const NEW_TEXT_FILES = [
  "extensions/gemini-cli/gemini-extension.json",
  "extensions/gemini-cli/GEMINI.md",
  "clients/antigravity/plugin.json",
  "clients/antigravity/mcp_config.json",
  "clients/antigravity/README.md",
  "clients/antigravity/skills/noteflix-study-loop/SKILL.md",
];

// Every platform manifest and instruction file is scanned for secrets.
const SECRET_SCAN_FILES = [
  ".claude-plugin/plugin.json",
  ".codex-plugin/plugin.json",
  ".mcp.json",
  ".app.json",
  ...NEW_TEXT_FILES,
];

const BANNED_PHRASES = [
  /\bmight\b/i,
  /\bperhaps\b/i,
  /\bpossibly\b/i,
  /\bhopefully\b/i,
  /\barguably\b/i,
  /\bit seems\b/i,
  /\bseems to\b/i,
  /\bi think\b/i,
  /\bwe believe\b/i,
  /\bshould work\b/i,
  /\btry to\b/i,
  /\bas an ai\b/i,
  /\blanguage model\b/i,
  /\bit is worth noting\b/i,
  /\bit's worth noting\b/i,
  /\bplease note\b/i,
  /\bdelve\b/i,
  /\bseamless(ly)?\b/i,
  /\bleverag(e|es|ing)\b/i,
  /\bin today's\b/i,
  /\bgame[- ]changer\b/i,
  /\bunlock (the|your) potential\b/i,
];

const MIDDLE_DOT = "\u00B7";

const SECRET_PATTERNS = [
  { label: "private key block", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: "AWS access key", re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { label: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { label: "GitHub token", re: /\b(ghp|gho|ghu|ghs|ghr|github_pat)_[0-9A-Za-z_]{20,}\b/ },
  { label: "Slack token", re: /\bxox[abprs]-[0-9A-Za-z-]{10,}\b/ },
  { label: "OpenAI or Anthropic key", re: /\bsk-(ant-|proj-)?[0-9A-Za-z_-]{20,}\b/ },
  { label: "Stripe key", re: /\b(sk|rk)_live_[0-9A-Za-z]{16,}\b/ },
  { label: "JWT", re: /\beyJ[0-9A-Za-z_-]{10,}\.eyJ[0-9A-Za-z_-]{10,}\.[0-9A-Za-z_-]{10,}\b/ },
  {
    label: "credential assignment",
    re: /["']?\b(api[_-]?key|client[_-]?secret|secret[_-]?key|access[_-]?token|refresh[_-]?token|password|bearer)\b["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i,
  },
  { label: "Authorization header value", re: /Authorization["']?\s*[:=]\s*["']?(Bearer|Basic)\s+[0-9A-Za-z._~+/=-]{12,}/i },
];

const errors = [];
const fail = (file, message) => errors.push(`${file}: ${message}`);

function readText(file) {
  const path = join(root, file);
  if (!existsSync(path) || !statSync(path).isFile()) {
    fail(file, "file is missing");
    return null;
  }
  return readFileSync(path, "utf8");
}

function readJson(file) {
  const text = readText(file);
  if (text === null) return null;
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      fail(file, "top level must be a JSON object");
      return null;
    }
    return value;
  } catch (error) {
    fail(file, `invalid JSON (${error.message})`);
    return null;
  }
}

const isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0;
const isSemver = (value) => typeof value === "string" && /^\d+\.\d+\.\d+$/.test(value);

function requireString(file, obj, key) {
  if (!isNonEmptyString(obj?.[key])) fail(file, `"${key}" must be a non-empty string`);
}

function requireUrl(file, label, actual) {
  if (actual !== MCP_URL) fail(file, `${label} must be exactly ${MCP_URL} (found ${JSON.stringify(actual)})`);
}

function requireFile(file, baseDir, ref) {
  const target = resolve(join(root, baseDir), ref);
  if (!target.startsWith(root + sep)) {
    fail(file, `path ${ref} escapes the repository`);
    return null;
  }
  if (!existsSync(target) || !statSync(target).isFile()) {
    fail(file, `referenced file ${ref} is missing`);
    return null;
  }
  return target;
}

// 1. Claude Code
{
  const file = ".claude-plugin/plugin.json";
  const manifest = readJson(file);
  if (manifest) {
    if (manifest.name !== PLUGIN_NAME) fail(file, `"name" must be "${PLUGIN_NAME}"`);
    requireString(file, manifest, "description");
    if (!isSemver(manifest.version)) fail(file, `"version" must be semver`);
  }
}

// 2. ChatGPT and Codex
{
  const file = ".codex-plugin/plugin.json";
  const manifest = readJson(file);
  if (manifest) {
    requireString(file, manifest, "name");
    requireString(file, manifest, "description");
    if (!isSemver(manifest.version)) fail(file, `"version" must be semver`);
    if (manifest.mcpServers !== "./.mcp.json") fail(file, `"mcpServers" must point to ./.mcp.json`);
    if (isNonEmptyString(manifest.skills)) {
      const skillsDir = resolve(root, manifest.skills);
      if (!existsSync(skillsDir) || !statSync(skillsDir).isDirectory()) fail(file, `skills directory ${manifest.skills} is missing`);
    } else {
      fail(file, `"skills" must be a non-empty string`);
    }
    const logo = manifest.interface?.logo;
    if (isNonEmptyString(logo)) requireFile(file, ".", logo);
  }
}

// Shared MCP config for Claude Code and Codex
{
  const file = ".mcp.json";
  const config = readJson(file);
  if (config) {
    const server = config.mcpServers?.noteflix;
    if (!server) fail(file, `mcpServers.noteflix is missing`);
    else {
      requireUrl(file, "mcpServers.noteflix.url", server.url);
      if (server.type !== "http") fail(file, `mcpServers.noteflix.type must be "http"`);
    }
  }
}

// 3. Gemini CLI
{
  const file = "extensions/gemini-cli/gemini-extension.json";
  const manifest = readJson(file);
  if (manifest) {
    if (manifest.name !== PLUGIN_NAME) fail(file, `"name" must be "${PLUGIN_NAME}"`);
    if (manifest.version !== "1.0.0") fail(file, `"version" must be "1.0.0"`);
    requireString(file, manifest, "description");
    if (manifest.contextFileName !== "GEMINI.md") fail(file, `"contextFileName" must be "GEMINI.md"`);
    const servers = manifest.mcpServers;
    if (!servers || typeof servers !== "object" || Object.keys(servers).length !== 1 || !servers.noteflix) {
      fail(file, `mcpServers must contain only "noteflix"`);
    } else {
      requireUrl(file, "mcpServers.noteflix.httpUrl", servers.noteflix.httpUrl);
      const extra = Object.keys(servers.noteflix).filter((key) => key !== "httpUrl");
      if (extra.length) fail(file, `mcpServers.noteflix has unexpected keys: ${extra.join(", ")}`);
    }
  }
  const context = readText("extensions/gemini-cli/GEMINI.md");
  if (context !== null) {
    if (!context.includes(MCP_URL)) fail("extensions/gemini-cli/GEMINI.md", `must reference ${MCP_URL}`);
    for (const required of ["create_private_note", "Save this as a private Noteflix note?"]) {
      if (!context.includes(required)) fail("extensions/gemini-cli/GEMINI.md", `must document ${JSON.stringify(required)}`);
    }
  }
}

// 4. Antigravity
{
  const file = "clients/antigravity/plugin.json";
  const manifest = readJson(file);
  if (manifest) {
    const keys = Object.keys(manifest);
    const extra = keys.filter((key) => !ANTIGRAVITY_KEYS.includes(key));
    const missing = ANTIGRAVITY_KEYS.filter((key) => !keys.includes(key));
    if (extra.length) fail(file, `unexpected top-level keys: ${extra.join(", ")}`);
    if (missing.length) fail(file, `missing top-level keys: ${missing.join(", ")}`);
    if (manifest.name !== PLUGIN_NAME) fail(file, `"name" must be "${PLUGIN_NAME}"`);
    if (manifest.displayName !== "Noteflix Study Loop") fail(file, `"displayName" must be "Noteflix Study Loop"`);
    if (manifest.version !== "1.0.0") fail(file, `"version" must be "1.0.0"`);
    requireString(file, manifest, "description");
    if (manifest.logo !== "./assets/noteflix-icon.png") fail(file, `"logo" must be "./assets/noteflix-icon.png"`);
    else {
      const logoPath = requireFile(file, dirname(file), manifest.logo);
      if (logoPath) {
        const png = readFileSync(logoPath);
        const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        if (!png.subarray(0, 8).equals(signature)) fail(file, `logo is not a PNG file`);
      }
    }
    const prompts = manifest.suggestedPrompts;
    if (!Array.isArray(prompts) || prompts.length !== 3) fail(file, `"suggestedPrompts" must contain exactly 3 prompts`);
    else {
      prompts.forEach((prompt, index) => {
        if (!isNonEmptyString(prompt)) fail(file, `suggestedPrompts[${index}] must be a non-empty string`);
      });
      if (new Set(prompts).size !== prompts.length) fail(file, `suggestedPrompts must be unique`);
    }
    const author = manifest.author;
    if (!author || typeof author !== "object" || author.name !== "Noteflix" || author.url !== "https://noteflix.com") {
      fail(file, `"author" must be {"name": "Noteflix", "url": "https://noteflix.com"}`);
    }
    if (manifest.homepage !== "https://chatgpt.noteflix.com/about") fail(file, `"homepage" must be "https://chatgpt.noteflix.com/about"`);
  }

  const mcpFile = "clients/antigravity/mcp_config.json";
  const config = readJson(mcpFile);
  if (config) {
    const servers = config.mcpServers;
    if (!servers || typeof servers !== "object" || Object.keys(servers).length !== 1 || !servers.noteflix) {
      fail(mcpFile, `mcpServers must contain only "noteflix"`);
    } else {
      requireUrl(mcpFile, "mcpServers.noteflix.url", servers.noteflix.url);
      const extra = Object.keys(servers.noteflix).filter((key) => key !== "url");
      if (extra.length) fail(mcpFile, `mcpServers.noteflix has unexpected keys: ${extra.join(", ")}`);
    }
  }

  const skillFile = "clients/antigravity/skills/noteflix-study-loop/SKILL.md";
  const skill = readText(skillFile);
  if (skill !== null) {
    const match = skill.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
    if (!match) fail(skillFile, "must start with YAML frontmatter delimited by ---");
    else {
      const fields = {};
      for (const line of match[1].split(/\r?\n/)) {
        const pair = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
        if (!pair) {
          fail(skillFile, `frontmatter line is not a simple key: value pair: ${JSON.stringify(line)}`);
          continue;
        }
        fields[pair[1]] = pair[2].trim();
      }
      const keys = Object.keys(fields);
      if (keys.length !== 2 || fields.name === undefined || fields.description === undefined) {
        fail(skillFile, `frontmatter must contain exactly "name" and "description" (found ${keys.join(", ")})`);
      }
      if (fields.name !== PLUGIN_NAME) fail(skillFile, `frontmatter name must be "${PLUGIN_NAME}"`);
      if (!isNonEmptyString(fields.description)) fail(skillFile, "frontmatter description must be non-empty");
    }
    for (const required of [MCP_URL, "create_private_note", "Save this as a private Noteflix note?"]) {
      if (!skill.includes(required)) fail(skillFile, `must document ${JSON.stringify(required)}`);
    }
  }
}

// Every MCP URL across the new packages must be the first-party endpoint.
for (const file of NEW_TEXT_FILES) {
  const text = readText(file);
  if (text === null) continue;
  for (const url of text.match(/https?:\/\/[^\s"'`)<>]+\/mcp\b[^\s"'`)<>]*/g) ?? []) {
    if (url !== MCP_URL) fail(file, `unexpected MCP URL ${url}`);
  }
}

// Copy rules for new files.
for (const file of NEW_TEXT_FILES) {
  const text = readText(file);
  if (text === null) continue;
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    if (line.includes(MIDDLE_DOT)) fail(`${file}:${index + 1}`, "contains a middle dot");
    for (const phrase of BANNED_PHRASES) {
      if (phrase.test(line)) fail(`${file}:${index + 1}`, `contains banned phrase ${phrase}`);
    }
  });
}

// The validator itself is also a new file and carries no middle dot.
{
  const self = "scripts/validate-plugins.mjs";
  const text = readText(self);
  if (text !== null && text.includes(MIDDLE_DOT)) fail(self, "contains a middle dot");
}

// Secret scan.
for (const file of SECRET_SCAN_FILES) {
  const text = readText(file);
  if (text === null) continue;
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    for (const { label, re } of SECRET_PATTERNS) {
      if (re.test(line)) fail(`${file}:${index + 1}`, `looks like a hardcoded secret (${label})`);
    }
  });
}

if (errors.length) {
  console.error(`Plugin validation failed with ${errors.length} error(s):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log("All 4 platform packages are valid: Claude Code, ChatGPT/Codex, Gemini CLI, Antigravity.");
