import { getCursorIntegrationStatus } from "@/lib/orchestration/cursor-config";
import { getTelegramChatIdStatus } from "@/lib/telegram/chat-id";
import { SystemHaltControls } from "@/components/system/system-halt-controls";

export default async function SettingsPage() {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const telegramConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN);
  const telegramPolling = process.env.TELEGRAM_POLLING === "true";
  const telegramToken = process.env.TELEGRAM_BOT_TOKEN
    ? `${process.env.TELEGRAM_BOT_TOKEN.slice(0, 8)}…${process.env.TELEGRAM_BOT_TOKEN.slice(-4)}`
    : "Not configured";
  const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:3001";
  const telegramChat = await getTelegramChatIdStatus();
  const defaultChatId =
    telegramChat.resolvedChatId ??
    (telegramChat.envChatId || "Not set — send /start to @cornus_coginator_bot");
  const cursor = getCursorIntegrationStatus();

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-2xl font-semibold text-matrix">Settings</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Integrations, Telegram bot, orchestration defaults, and environment config.
        </p>
      </section>

      <SystemHaltControls variant="panel" />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Application
          </h3>
          <dl className="mt-4 space-y-3 font-mono text-xs">
            <div>
              <dt className="text-muted">NEXT_PUBLIC_APP_URL</dt>
              <dd className="mt-1 text-foreground">{appUrl}</dd>
            </div>
            <div>
              <dt className="text-muted">Default execution mode</dt>
              <dd className="mt-1 text-foreground">DAG</dd>
            </div>
            <div>
              <dt className="text-muted">Agent execution</dt>
              <dd className="mt-1 text-foreground">
                {cursor.mode === "cursor-sdk" ? "Cursor SDK (live)" : "Simulated (MVP stub)"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Realtime
          </h3>
          <dl className="mt-4 space-y-3 font-mono text-xs">
            <div>
              <dt className="text-muted">Socket.IO URL</dt>
              <dd className="mt-1 text-foreground">{socketUrl}</dd>
            </div>
            <div>
              <dt className="text-muted">Worker</dt>
              <dd className="mt-1 text-foreground">
                Run <code className="text-matrix">npm run worker</code> for projections,
                orchestration, and socket server
              </dd>
            </div>
          </dl>
        </div>

        <div className="pixel-border rounded bg-panel/70 p-4 lg:col-span-2">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Cursor IDE Integration
          </h3>
          <p
            className={`mt-2 text-sm ${cursor.configured ? "text-matrix" : "text-amber"}`}
          >
            {cursor.configured
              ? "● Configured — orchestration dispatches to Cursor SDK"
              : "○ Not configured — set CURSOR_API_KEY in .env and restart the worker"}
          </p>
          <dl className="mt-4 space-y-3 font-mono text-xs">
            <div>
              <dt className="text-muted">Mode</dt>
              <dd className="mt-1 text-foreground">{cursor.mode}</dd>
            </div>
            <div>
              <dt className="text-muted">API key (masked)</dt>
              <dd className="mt-1 text-foreground">{cursor.apiKeyHint}</dd>
            </div>
            <div>
              <dt className="text-muted">Runtime</dt>
              <dd className="mt-1 text-foreground">{cursor.runtime}</dd>
            </div>
            <div>
              <dt className="text-muted">Model</dt>
              <dd className="mt-1 text-foreground">{cursor.model}</dd>
            </div>
            <div>
              <dt className="text-muted">Local workspace fallback</dt>
              <dd className="mt-1 break-all text-foreground">{cursor.localCwd}</dd>
            </div>
          </dl>
          <div className="mt-4 rounded border border-border bg-surface/50 p-3">
            <p className="font-mono text-[10px] uppercase text-muted">Setup</p>
            <ol className="mt-2 list-decimal space-y-1 pl-4 font-mono text-xs text-muted">
              <li>Open this repo in Cursor IDE</li>
              <li>
                Create an API key at{" "}
                <span className="text-matrix-dim">cursor.com/dashboard/integrations</span>
              </li>
              <li>
                Set <code className="text-matrix">CURSOR_API_KEY</code> in{" "}
                <code className="text-matrix">.env</code>
              </li>
              <li>
                Set project repo <code className="text-matrix">localPath</code> or{" "}
                <code className="text-matrix">CURSOR_LOCAL_CWD</code>
              </li>
              <li>
                Restart <code className="text-matrix">npm run worker</code>
              </li>
            </ol>
          </div>
          <p className="mt-4 text-xs text-muted">
            Full guide: <code className="text-matrix-dim">docs/cursor-integration.md</code>
          </p>
        </div>

        <div className="pixel-border rounded bg-panel/70 p-4 lg:col-span-2">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Telegram Bot
          </h3>
          <p
            className={`mt-2 text-sm ${telegramConfigured ? "text-matrix" : "text-amber"}`}
          >
            {telegramConfigured ? "● Configured" : "○ Not configured — set TELEGRAM_BOT_TOKEN in .env"}
          </p>
          <dl className="mt-4 space-y-3 font-mono text-xs">
            <div>
              <dt className="text-muted">Token (masked)</dt>
              <dd className="mt-1 text-foreground">{telegramToken}</dd>
            </div>
            <div>
              <dt className="text-muted">Default chat ID</dt>
              <dd className="mt-1 text-foreground">
                {defaultChatId}
                {telegramChat.source === "registered" ? (
                  <span className="ml-2 text-matrix">(auto from /start)</span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Polling mode</dt>
              <dd className="mt-1 text-foreground">
                {telegramPolling
                  ? "● Enabled — worker long-polls Telegram (no webhook needed)"
                  : "○ Disabled — set TELEGRAM_POLLING=true for local dev"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Webhook</dt>
              <dd className="mt-1 text-foreground">
                POST {appUrl}/api/telegram/webhook
              </dd>
            </div>
          </dl>
          <div className="mt-4 rounded border border-border bg-surface/50 p-3">
            <p className="font-mono text-[10px] uppercase text-muted">Commands</p>
            <p className="mt-2 font-mono text-xs text-muted">
              /status · /project &lt;id&gt; · /agents · /approve &lt;id&gt; · /reject &lt;id&gt; ·
              /run &lt;project-id&gt; · /pause &lt;project-id&gt; · /resume &lt;project-id&gt; ·
              /halt · /resume-all ·
              /blocked · /chat &lt;msg&gt;
            </p>
            <p className="mt-2 font-mono text-xs text-matrix-dim">
              Любой текст без / — чат с Root Orchestrator (тот же поток, что в приложении).
            </p>
          </div>
          <p className="mt-4 text-xs text-muted">
            Set webhook:{" "}
            <code className="text-matrix-dim">
              curl &quot;https://api.telegram.org/bot$TOKEN/setWebhook?url={appUrl}/api/telegram/webhook&quot;
            </code>
          </p>
        </div>
      </div>
    </div>
  );
}
