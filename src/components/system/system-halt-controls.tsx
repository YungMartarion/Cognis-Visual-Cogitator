"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchJson } from "@/lib/fetch-json";
import type { SystemStatus } from "@/lib/api/types";

interface SystemHaltControlsProps {
  variant?: "banner" | "panel";
}

export function SystemHaltControls({ variant = "banner" }: SystemHaltControlsProps) {
  const router = useRouter();
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState<"halt" | "resume" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reason, setReason] = useState("");

  useEffect(() => {
    void fetchJson<SystemStatus>("/api/system/status")
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  async function refreshStatus() {
    try {
      const data = await fetchJson<SystemStatus>("/api/system/status");
      setStatus(data);
    } catch {
      setStatus(null);
    }
  }

  async function handleHalt() {
    setLoading("halt");
    setError(null);

    try {
      await fetchJson("/api/system/halt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: reason.trim() || "Остановка всех агентов оператором",
        }),
      });
      setConfirmOpen(false);
      setReason("");
      await refreshStatus();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Halt failed");
    } finally {
      setLoading(null);
    }
  }

  async function handleResume() {
    setLoading("resume");
    setError(null);

    try {
      await fetchJson("/api/system/resume", { method: "POST" });
      await refreshStatus();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resume failed");
    } finally {
      setLoading(null);
    }
  }

  const halted = status?.halted ?? false;

  if (variant === "panel") {
    return (
      <div className="pixel-border rounded bg-panel/70 p-4 space-y-4">
        <div>
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Глобальная остановка · System Halt
          </h3>
          <p className="mt-2 text-sm text-muted">
            Останавливает все активные проекты, отменяет очереди и прерывает
            выполнение агентов. Данные не удаляются — только отмена текущей работы.
            После возобновления проекты остаются на паузе до ручного /resume.
          </p>
        </div>

        {halted ? (
          <div className="rounded border border-amber/50 bg-amber/10 px-3 py-2 text-sm text-amber">
            <p className="font-medium">Система остановлена</p>
            {status?.reason ? (
              <p className="mt-1 text-xs text-muted">{status.reason}</p>
            ) : null}
            <p className="mt-1 font-mono text-[10px] text-muted">
              Проектов на паузе: {status?.pausedProjects ?? 0} · Отменённых
              запусков: {status?.canceledRuns ?? 0}
            </p>
          </div>
        ) : null}

        {error ? <p className="text-sm text-danger">{error}</p> : null}

        <div className="flex flex-wrap gap-2">
          {halted ? (
            <button
              type="button"
              disabled={!!loading}
              onClick={() => void handleResume()}
              className="rounded border border-matrix px-3 py-1.5 font-mono text-xs text-matrix hover:bg-panel disabled:opacity-50"
            >
              {loading === "resume" ? "…" : "Возобновить · Resume"}
            </button>
          ) : (
            <button
              type="button"
              disabled={!!loading}
              onClick={() => setConfirmOpen(true)}
              className="rounded border border-amber/60 bg-amber/10 px-3 py-1.5 font-mono text-xs text-amber hover:border-amber disabled:opacity-50"
            >
              Остановить всех агентов
            </button>
          )}
        </div>

        {confirmOpen ? (
          <HaltConfirmDialog
            reason={reason}
            loading={loading === "halt"}
            onReasonChange={setReason}
            onCancel={() => {
              setConfirmOpen(false);
              setReason("");
            }}
            onConfirm={() => void handleHalt()}
          />
        ) : null}
      </div>
    );
  }

  return (
    <>
      {halted ? (
        <div className="rounded border border-amber/50 bg-amber/10 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-sm uppercase text-amber">
                ⚠ Система остановлена · All agents halted
              </p>
              {status?.reason ? (
                <p className="mt-1 text-xs text-muted">{status.reason}</p>
              ) : null}
            </div>
            <button
              type="button"
              disabled={!!loading}
              onClick={() => void handleResume()}
              className="rounded border border-matrix px-3 py-1.5 font-mono text-xs text-matrix hover:bg-panel disabled:opacity-50"
            >
              {loading === "resume" ? "…" : "Возобновить"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!!loading}
            onClick={() => setConfirmOpen(true)}
            className="rounded border border-amber/60 bg-amber/10 px-4 py-2 font-mono text-xs uppercase text-amber hover:border-amber disabled:opacity-50"
          >
            Остановить всех агентов
          </button>
          {error ? <span className="text-xs text-danger">{error}</span> : null}
        </div>
      )}

      {confirmOpen ? (
        <HaltConfirmDialog
          reason={reason}
          loading={loading === "halt"}
          onReasonChange={setReason}
          onCancel={() => {
            setConfirmOpen(false);
            setReason("");
          }}
          onConfirm={() => void handleHalt()}
        />
      ) : null}
    </>
  );
}

function HaltConfirmDialog({
  reason,
  loading,
  onReasonChange,
  onCancel,
  onConfirm,
}: {
  reason: string;
  loading: boolean;
  onReasonChange: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        className="pixel-border w-full max-w-md rounded bg-panel p-5 shadow-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="halt-dialog-title"
      >
        <h4
          id="halt-dialog-title"
          className="font-mono text-sm uppercase tracking-[0.15em] text-amber"
        >
          Подтвердите остановку
        </h4>
        <p className="mt-3 text-sm text-muted">
          Все активные проекты будут поставлены на паузу, очереди оркестрации
          очищены, текущие запуски агентов отменены. Это действие не удаляет
          данные.
        </p>
        <label className="mt-4 block">
          <span className="font-mono text-[10px] uppercase text-muted">
            Причина (необязательно)
          </span>
          <input
            type="text"
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="Например: плановое обслуживание"
            className="mt-1 w-full rounded border border-border bg-surface px-3 py-2 text-sm"
          />
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rounded border border-border px-3 py-1.5 font-mono text-xs hover:border-matrix disabled:opacity-50"
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="rounded border border-amber/60 bg-amber/10 px-3 py-1.5 font-mono text-xs text-amber hover:border-amber disabled:opacity-50"
          >
            {loading ? "Останавливаем…" : "Остановить всех"}
          </button>
        </div>
      </div>
    </div>
  );
}
