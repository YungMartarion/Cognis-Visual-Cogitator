import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mdToPdf } from "md-to-pdf";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readmeMd = join(root, "docs", "README.md");
const generated = new Date().toISOString().slice(0, 10);

/** @type {Record<string, {
 *   dir: string;
 *   subtitle: string;
 *   meta: string;
 *   handbookTitle: string;
 *   indexSection: RegExp;
 *   indexHeading: string;
 * }>} */
const LOCALES = {
  ru: {
    dir: "ru",
    subtitle: "Документация проекта (RU)",
    meta: "Внутренний control plane для оркестрации AI-агентов",
    handbookTitle: "Справочник проекта",
    indexSection: /##\s+Основная документация/i,
    indexHeading: "## Индекс документации",
  },
  en: {
    dir: "en",
    subtitle: "Project documentation (EN)",
    meta: "Internal control plane for AI agent orchestration",
    handbookTitle: "Project Handbook",
    indexSection: /##\s+Main documentation\s+\(EN\)/i,
    indexHeading: "## Documentation Index",
  },
};

/**
 * @param {string} text
 * @param {RegExp} sectionRe
 * @param {string} indexHeading
 */
function extractIndexFromReadme(text, sectionRe, indexHeading) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => sectionRe.test(l));
  if (start === -1) return "";
  const out = ["<div class=\"doc-index\">", "", indexHeading, ""];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^## /.test(line) && !sectionRe.test(line)) break;
    if (line.trim()) out.push(line);
  }
  out.push("", "</div>", "");
  return out.join("\n");
}

/**
 * @param {"ru" | "en"} locale
 */
async function buildPdf(locale) {
  const cfg = LOCALES[locale];
  const localeDir = join(root, "docs", cfg.dir);
  const projectMd = join(localeDir, "PROJECT.md");
  const styles = join(localeDir, "pdf-styles.css");
  const outPdf = join(localeDir, "Cognis-Visual-Cogitator.pdf");

  const titleBlock = `
<div class="title-page">

# Cognis Visual Cogitator

<p class="subtitle">${cfg.subtitle}</p>

<p class="meta">${cfg.meta}<br/>Generated: ${generated}</p>

</div>
`;

  const project = readFileSync(projectMd, "utf8");
  let index = "";
  try {
    index = extractIndexFromReadme(
      readFileSync(readmeMd, "utf8"),
      cfg.indexSection,
      cfg.indexHeading,
    );
  } catch {
    index = "";
  }

  const projectBody = project.replace(/^#\s+[^\n]+\n+/, "");
  const combined = `${titleBlock}\n${index}\n# ${cfg.handbookTitle}\n\n${projectBody}`;

  const pdfOptions = {
    format: "A4",
    printBackground: true,
    margin: { top: "18mm", bottom: "22mm", left: "18mm", right: "18mm" },
  };

  await mdToPdf(
    { content: combined },
    {
      dest: outPdf,
      document_title: "Cognis Visual Cogitator",
      md_file_encoding: "utf8",
      stylesheet: [styles],
      pdf_options: pdfOptions,
    },
  );

  const size = readFileSync(outPdf).length;
  console.log(`[${locale}] PDF: ${outPdf}`);
  console.log(`[${locale}] Size: ${size} bytes (${(size / 1024).toFixed(1)} KiB)`);
}

const argLocales = process.argv.slice(2).filter((a) => a in LOCALES);
const targets = argLocales.length ? argLocales : ["ru", "en"];

for (const locale of targets) {
  await buildPdf(/** @type {"ru" | "en"} */ (locale));
}
