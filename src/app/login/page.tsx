"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FetchJsonError, fetchJson } from "@/lib/fetch-json";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@localhost");
  const [password, setPassword] = useState("changeme");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await fetchJson("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
    } catch (err) {
      setLoading(false);
      setError(err instanceof FetchJsonError ? err.message : "Login failed");
      return;
    }

    setLoading(false);

    router.push("/");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-md">
      <h2 className="text-2xl font-semibold text-matrix">Operator Sign In</h2>
      <p className="mt-1 text-sm text-muted">
        Single-user local access for internal control plane.
      </p>

      <form
        onSubmit={handleSubmit}
        className="pixel-border mt-6 space-y-4 rounded bg-panel/80 p-5"
      >
        <label className="block text-sm">
          <span className="font-mono text-xs uppercase text-muted">Email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded border border-border bg-surface px-3 py-2 text-foreground outline-none focus:border-matrix"
          />
        </label>

        <label className="block text-sm">
          <span className="font-mono text-xs uppercase text-muted">
            Password
          </span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded border border-border bg-surface px-3 py-2 text-foreground outline-none focus:border-matrix"
          />
        </label>

        {error ? <p className="text-sm text-danger">{error}</p> : null}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded border border-matrix bg-matrix/10 px-4 py-2 font-mono text-sm text-matrix transition hover:bg-matrix/20 disabled:opacity-50"
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}
