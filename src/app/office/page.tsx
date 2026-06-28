import { listAgents } from "@/lib/agents/queries";
import { prisma } from "@/lib/prisma";
import { OfficeView } from "@/components/office/office-view";

type PageProps = {
  searchParams: Promise<{ projectId?: string }>;
};

export default async function OfficePage({ searchParams }: PageProps) {
  const { projectId: queryProjectId } = await searchParams;

  const projects = await prisma.project.findMany({
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true, status: true },
  });

  const selectedProjectId =
    queryProjectId && projects.some((p) => p.id === queryProjectId)
      ? queryProjectId
      : (projects.find((p) => p.status === "ACTIVE")?.id ?? projects[0]?.id);

  const agents = selectedProjectId
    ? await listAgents({ projectId: selectedProjectId })
    : [];

  return (
    <OfficeView
      agents={agents}
      projects={projects}
      selectedProjectId={selectedProjectId}
    />
  );
}
