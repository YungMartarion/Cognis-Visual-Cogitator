import { existsSync, statSync } from "fs";
import path from "path";

export class LocalPathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LocalPathError";
  }
}

export function validateLocalPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new LocalPathError("Local path is required");
  }

  const normalized = path.resolve(trimmed);

  if (!existsSync(normalized)) {
    throw new LocalPathError(`Path does not exist: ${normalized}`);
  }

  const stat = statSync(normalized);
  if (!stat.isDirectory()) {
    throw new LocalPathError(`Path is not a directory: ${normalized}`);
  }

  return normalized;
}

export function localPathRepoName(localPath: string): string {
  return path.basename(localPath) || "local";
}

/** Extract a filesystem path from operator free text (Windows or Unix). */
export function extractLocalPathFromMessage(message: string): string | undefined {
  const pathKeyword = message.match(
    /(?:путь|path)\s*[:=]?\s*([^\s«»"'`]+)/i,
  );
  if (pathKeyword?.[1]?.trim()) {
    return pathKeyword[1].trim();
  }

  const quoted = message.match(/[«"'`]([^»"'`]+)[»"'`]/);
  if (quoted?.[1]?.trim() && looksLikePath(quoted[1])) {
    return quoted[1].trim();
  }

  const win = message.match(/([A-Za-z]:[\\/][^\s«»"'`,]+)/);
  if (win?.[1]) {
    return win[1].trim();
  }

  const unix = message.match(/(?:^|\s)(\/(?:[\w.-]+\/)*[\w.-]+)/);
  if (unix?.[1]) {
    return unix[1].trim();
  }

  return undefined;
}

function looksLikePath(value: string): boolean {
  return /^([A-Za-z]:[\\/]|\/)/.test(value.trim());
}
