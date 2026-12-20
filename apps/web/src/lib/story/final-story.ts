import { prisma } from "@fabulo/db";
import { assertHost, loadActorRoom, type LocalActor } from "@/lib/local-mode/actor";
import { LocalModeError } from "@/lib/local-mode/service";
import { renderStoryHtml } from "./export-html";
import { getCallCap, startStoryJob } from "./job";
import { MAX_ATTEMPTS } from "./claude";
import { isClaudeConfigured } from "./provider";
import type { ProviderName } from "./types";

export type FinalStory = {
  /** EMPTY: no round had a winner, so there is nothing to tell. */
  status: "GENERATING" | "READY" | "EMPTY";
  /** Null until the text is composed; the sections come with it. */
  title: string | null;
  provider: ProviderName | null;
  sections: Array<{
    position: number;
    roundNumber: number;
    text: string;
    author: string;
    /** Null until the illustration is made. */
    imageUrl: string | null;
    imageAlt: string;
    /** Made offline because the provider failed. */
    isFallback: boolean;
  }>;
  exportUrl: string | null;
  /** For the host, when some parts are fallbacks and Claude can try them again. */
  canRetry: boolean;
};

type StoryForRetry = {
  status: string;
  errorCode: string | null;
  callCount: number;
  sections: Array<{ imageErrorCode: string | null }>;
};

function canRetry(story: StoryForRetry): boolean {
  return (
    isClaudeConfigured() &&
    story.status === "DONE" &&
    (story.errorCode !== null || story.sections.some((section) => section.imageErrorCode)) &&
    story.callCount + MAX_ATTEMPTS <= getCallCap(story.sections.length)
  );
}

function roomPath(roomCode: string): string {
  return `/api/local/rooms/${encodeURIComponent(roomCode)}`;
}

/**
 * The final story of a finished room. Also starts or resumes its generation when needed: there is
 * no background worker. Never includes the illustrations themselves.
 */
export async function loadFinalStory(
  room: { id: string; code: string },
  isHost: boolean,
): Promise<FinalStory | null> {
  const story = await prisma.story.findUnique({
    where: { roomId: room.id },
    select: {
      id: true,
      status: true,
      leaseUntil: true,
      title: true,
      provider: true,
      errorCode: true,
      callCount: true,
      sections: {
        select: {
          position: true,
          roundNumber: true,
          text: true,
          author: true,
          imagePrompt: true,
          imageProvider: true,
          imageErrorCode: true,
          updatedAt: true,
        },
        orderBy: { position: "asc" },
      },
    },
  });

  if (!story) {
    return null;
  }

  startStoryJob(story);

  const hasText = story.title !== null;
  const base = roomPath(room.code);

  return {
    status: story.status !== "DONE" ? "GENERATING" : hasText ? "READY" : "EMPTY",
    title: story.title,
    provider: story.provider as ProviderName | null,
    sections: hasText
      ? story.sections.map((section) => ({
          position: section.position,
          roundNumber: section.roundNumber,
          text: section.text,
          author: section.author,
          // Versioned, so that the browser may cache it and still sees a retried illustration.
          imageUrl: section.imageProvider
            ? `${base}/illustrations/${section.position}?v=${section.updatedAt.getTime()}`
            : null,
          imageAlt: section.imagePrompt,
          isFallback: story.errorCode !== null || section.imageErrorCode !== null,
        }))
      : [],
    exportUrl: hasText ? `${base}/story/export` : null,
    canRetry: isHost && canRetry(story),
  };
}

async function loadStory(actor: LocalActor) {
  const room = await loadActorRoom(prisma, actor);
  return prisma.story.findUnique({
    where: { roomId: room.id },
    include: { sections: { orderBy: { position: "asc" } } },
  });
}

export async function getIllustration(actor: LocalActor, position: number): Promise<string> {
  const story = await loadStory(actor);
  const svg = story?.title
    ? story.sections.find((entry) => entry.position === position)?.svg
    : null;

  if (!svg) {
    throw new LocalModeError(
      "Cette illustration n’existe pas encore.",
      404,
      "ILLUSTRATION_NOT_FOUND",
    );
  }

  return svg;
}

export async function exportStory(actor: LocalActor): Promise<string> {
  const story = await loadStory(actor);

  if (!story?.title) {
    throw new LocalModeError("L’histoire n’est pas encore écrite.", 409, "STORY_NOT_READY");
  }

  return renderStoryHtml({ title: story.title, sections: story.sections });
}

/** Makes the fallback parts again with Claude: the text (and so every section), or illustrations. */
export async function retryStory(actor: LocalActor): Promise<void> {
  assertHost(actor);

  await prisma.$transaction(async (tx) => {
    const room = await loadActorRoom(tx, actor);
    const story = await tx.story.findUnique({
      where: { roomId: room.id },
      include: { sections: { select: { imageErrorCode: true } } },
    });

    if (!story || !canRetry(story)) {
      throw new LocalModeError("Il n’y a rien à générer de nouveau.", 409, "RETRY_UNAVAILABLE");
    }

    if (story.errorCode) {
      await tx.story.update({
        where: { id: story.id },
        data: { status: "PENDING", title: null, provider: null, model: null, errorCode: null },
      });
      return;
    }

    await tx.storySection.updateMany({
      where: { storyId: story.id, imageErrorCode: { not: null } },
      data: { svg: null, imageProvider: null, imageErrorCode: null },
    });
    await tx.story.update({ where: { id: story.id }, data: { status: "PENDING" } });
  });
}
