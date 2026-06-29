export class FetchJsonError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly bodyPreview?: string,
  ) {
    super(message);
    this.name = "FetchJsonError";
  }
}

export async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  const contentType = res.headers.get("content-type") ?? "";

  if (!contentType.includes("application/json")) {
    const text = await res.text();
    const preview = text.slice(0, 120).replace(/\s+/g, " ");
    throw new FetchJsonError(
      res.ok
        ? "Expected JSON response"
        : `Request failed (${res.status})`,
      res.status,
      preview,
    );
  }

  const data = (await res.json()) as T;

  if (!res.ok) {
    const errBody = data as { error?: string };
    throw new FetchJsonError(
      errBody.error ?? `Request failed (${res.status})`,
      res.status,
    );
  }

  return data;
}
