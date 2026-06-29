import { existsSync, readdirSync } from "fs";
import { join } from "path";

export const PROJECT_DOCS_ROOT = "docs/projects";

/** Derive a stable docs folder slug from a project display name. */
export function projectDocsSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return slug || "project";
}

/**
 * Resolve the on-disk docs folder for a project name.
 * Uses exact slug match first, then fuzzy folder match (e.g. pre-seeded smoke folders).
 */
export function resolveProjectDocsSlug(projectName: string, cwd = process.cwd()): string {
  const docsDir = join(cwd, PROJECT_DOCS_ROOT);
  const slug = projectDocsSlug(projectName);

  if (!existsSync(docsDir)) return slug;
  if (existsSync(join(docsDir, slug))) return slug;

  const folders = readdirSync(docsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  const fuzzy = folders.find((f) => f.includes(slug) || slug.includes(f));
  return fuzzy ?? slug;
}

export function projectDocsRelativeDir(name: string, cwd = process.cwd()): string {
  return `${PROJECT_DOCS_ROOT}/${resolveProjectDocsSlug(name, cwd)}`;
}

export function projectDocsAbsoluteDir(name: string, cwd = process.cwd()): string {
  return join(cwd, projectDocsRelativeDir(name, cwd));
}
