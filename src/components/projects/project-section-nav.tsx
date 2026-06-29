"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SECTIONS = [
  { id: "board", label: "Board", href: "#board" },
  { id: "chat", label: "Orchestrator", href: "/chat" },
  { id: "discovery", label: "Discovery", href: "#discovery" },
  { id: "docs", label: "Docs", href: "#docs" },
  { id: "repo", label: "Repo", href: "#repo" },
  { id: "tasks", label: "Add task", href: "#tasks" },
  { id: "observability", label: "Observability", href: "#observability" },
] as const;

export function ProjectSectionNav({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  const onChatPage = pathname.endsWith("/chat");

  return (
    <nav
      aria-label="Project sections"
      className="sticky top-0 z-10 -mx-1 flex flex-wrap gap-1 border-b border-border bg-background/95 px-1 py-2 backdrop-blur-sm"
    >
      {SECTIONS.map(({ id, label, href }) => {
        const isChat = id === "chat";
        const target = isChat ? `/projects/${projectId}/chat` : `/projects/${projectId}${href}`;

        return (
          <Link
            key={id}
            href={target}
            className={`rounded border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition ${
              isChat && onChatPage
                ? "border-matrix/50 text-matrix"
                : "border-transparent text-muted hover:border-matrix/30 hover:text-matrix"
            }`}
            aria-current={isChat && onChatPage ? "page" : undefined}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
