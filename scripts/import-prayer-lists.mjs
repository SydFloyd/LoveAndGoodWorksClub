// node scripts/import-prayer-lists.mjs "/path/to/Prayer Requests" [--write]
// Preview is local. --write imports into the database configured for this checkout.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

function publicationDate(name) {
  const match = name.match(/\b(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})-(\d{1,2})-(\d{4}))(?=\D|$)/);
  if (!match) throw new Error(`Missing publication date in ${name}`);
  const [, y, m, d, month, day, year] = match;
  const date = [y ?? year, (m ?? month).padStart(2, "0"), (d ?? day).padStart(2, "0")].join("-");
  if (new Date(date + "T00:00:00Z").toISOString().slice(0, 10) !== date) {
    throw new Error(`Invalid date in ${name}`);
  }
  return date;
}

function readParagraphs(filename) {
  const result = spawnSync("pdftotext", ["-layout", "-enc", "UTF-8", filename, "-"], {
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
    timeout: 30_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0 || result.error) {
    throw new Error(`Could not extract ${path.basename(filename)}. Check the PDF and the Poppler installation.`);
  }
  const text = result.stdout;
  const paragraphs = [];
  let current = "";
  let margin;
  function finish() {
    if (current) paragraphs.push(current);
    current = "";
  }
  for (const line of text.replaceAll("\f", "\n").split(/\r?\n/)) {
    const value = line.trim();
    if (!value) {
      finish();
      continue;
    }
    const indent = line.search(/\S/);
    if (/^[•●▪]/.test(value) || (margin !== undefined && indent < margin)) finish();
    current = current ? current + " " + value : value;
    margin = indent;
  }
  finish();
  return paragraphs;
}

const args = process.argv.slice(2);
const [directory, mode] = args;
if (!directory || args.length > 2 || (mode && mode !== "--write")) {
  throw new Error("Usage: node scripts/import-prayer-lists.mjs <PDF directory> [--write]");
}
const files = (await readdir(directory, { withFileTypes: true })).filter(
  (entry) => entry.isFile() && /\.pdf$/i.test(entry.name),
);
if (!files.length) throw new Error("No PDFs found.");
const issues = new Map();
for (const { name } of files) {
  const date = publicationDate(name);
  const versions = issues.get(date) ?? [];
  versions.push({ name, amended: /\bamended\b/i.test(name) });
  issues.set(date, versions);
}

const lists = [];
for (const [date, versions] of [...issues].sort(([a], [b]) => a.localeCompare(b))) {
  const amendments = versions.filter((version) => version.amended);
  const candidates = amendments.length ? amendments : versions;
  if (candidates.length !== 1)
    throw new Error(`Ambiguous PDFs for ${date}. Choose one before import.`);
  const { name } = candidates[0];
  const filename = path.resolve(directory, name);
  const pdf = await readFile(filename);
  if (pdf.subarray(0, 5).toString() !== "%PDF-") throw new Error(`Invalid PDF for ${date}`);
  const paragraphs = readParagraphs(filename);
  // Retain the original PDF even when a scan has no text layer.
  lists.push({ date, pdf, paragraphs, hash: createHash("sha256").update(pdf).digest("hex") });
}

if (mode === "--write") {
  const { default: nextEnv } = await import("@next/env");
  nextEnv.loadEnvConfig(process.cwd());
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for --write.");
  const { default: postgres } = await import("postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  try {
    await sql.begin(async (tx) => {
      for (const list of lists) {
        await tx`
          insert into prayer_lists (published_on, original_pdf, paragraphs, file_hash)
          values (${list.date}, ${list.pdf}, ${tx.json(list.paragraphs)}, ${list.hash})
          on conflict (published_on) do update set
            original_pdf = excluded.original_pdf,
            paragraphs = excluded.paragraphs,
            file_hash = excluded.file_hash
          where prayer_lists.file_hash is distinct from excluded.file_hash
        `;
      }
    });
  } finally {
    await sql.end();
  }
}
console.log(
  `${mode ? "Imported" : "Previewed"} ${lists.length} dated lists from ${files.length} PDFs.`,
);
console.log(
  `Date range: ${lists[0].date} to ${lists.at(-1).date}. ${lists.filter((l) => l.paragraphs.length).length} lists have readable text.`,
);
