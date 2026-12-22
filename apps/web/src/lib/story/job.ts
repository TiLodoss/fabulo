import { prisma } from "@fabulo/db";
import { forEachLimited } from "@/lib/for-each-limited";
import { logger } from "@/lib/logger";
import { MAX_ATTEMPTS } from "./claude";
import { offlineProvider } from "./offline";
import { getStoryProvider } from "./provider";
import { isStoryHook } from "./hooks";
import { isStoryTheme, type StoryTheme } from "./themes";
import {
  GenerationError,
  type Generated,
  type GenerationErrorCode,
  type StoryPiece,
  type StoryProvider,
} from "./types";

/** Stories generated at the same time by this server (cost control). */
const MAX_RUNNING_STORIES = 2;
const ILLUSTRATION_CONCURRENCY = 3;
/** A run renews its lease while it works; once expired, the next state read resumes the story. */
export const LEASE_MS = 60_000;
const HEARTBEAT_MS = 20_000;

const running = new Map<string, Promise<void>>();

/**
 * At most MAX_ATTEMPTS calls for the text and for each illustration, twice over to allow a retry
 * by the host. Past it, parts are made offline. Bounded since a game has at most 10 rounds.
 */
export function getCallCap(sectionCount: number): number {
  return MAX_ATTEMPTS * (1 + sectionCount) * 2;
}

type Claimable = { id: string; status: string; leaseUntil: Date | null };

function isClaimable(story: Claimable, now: Date): boolean {
  return (
    story.status === "PENDING" ||
    (story.status === "RUNNING" && (story.leaseUntil === null || story.leaseUntil < now))
  );
}

/**
 * Starts the job of a story that waits for one, without waiting for it. Called by the state reads:
 * the app has no background worker, like for the rounds.
 */
export function startStoryJob(story: Claimable, now = new Date()): void {
  if (running.has(story.id) || running.size >= MAX_RUNNING_STORIES || !isClaimable(story, now)) {
    return;
  }

  const job = runStory(story.id, getStoryProvider())
    .catch((error: unknown) => {
      logger.error("Story job failed", {
        storyId: story.id,
        error: error instanceof Error ? error.stack : String(error),
      });
    })
    .finally(() => running.delete(story.id));
  running.set(story.id, job);
}

/** For tests: waits until the jobs started so far are over. */
export async function waitForStoryJobs(): Promise<void> {
  await Promise.all(running.values());
}

function leaseFrom(now: Date): Date {
  return new Date(now.getTime() + LEASE_MS);
}

/** Calls left for the story, shared by the illustrations drawn in parallel. */
class CallBudget {
  constructor(private available: number) {}

  reserve(): boolean {
    if (this.available < MAX_ATTEMPTS) return false;
    this.available -= MAX_ATTEMPTS;
    return true;
  }

  settle(attempts: number): void {
    this.available += MAX_ATTEMPTS - attempts;
  }
}

type Part<T> = Generated<T> & { provider: StoryProvider; errorCode: GenerationErrorCode | null };

/** Makes a part with the provider, or offline when it fails: the game always gets its story. */
async function makePart<T>(
  provider: StoryProvider,
  budget: CallBudget,
  make: (provider: StoryProvider) => Promise<Generated<T>>,
): Promise<Part<T>> {
  let errorCode: GenerationErrorCode | null = null;
  let spent = { attempts: 0, inputTokens: 0, outputTokens: 0 };

  if (provider !== offlineProvider) {
    if (budget.reserve()) {
      try {
        const result = await make(provider);
        budget.settle(result.attempts);
        return { ...result, provider, errorCode: null };
      } catch (error) {
        if (!(error instanceof GenerationError)) {
          throw error;
        }
        budget.settle(error.attempts);
        errorCode = error.code;
        spent = error;
      }
    } else {
      errorCode = "CALL_CAP";
    }
  }

  const offline = await make(offlineProvider);
  return {
    value: offline.value,
    attempts: spent.attempts,
    inputTokens: spent.inputTokens,
    outputTokens: spent.outputTokens,
    provider: offlineProvider,
    errorCode,
  };
}

function usage(part: Part<unknown>, now: Date) {
  return {
    callCount: { increment: part.attempts },
    inputTokens: { increment: part.inputTokens },
    outputTokens: { increment: part.outputTokens },
    leaseUntil: leaseFrom(now),
  };
}

/** Only non-sensitive diagnostics: never a text or a key. */
function logPart(storyId: string, part: Part<unknown>, startedAt: number, position?: number) {
  const meta = {
    storyId,
    part: position === undefined ? "text" : "illustration",
    position,
    provider: part.provider.name,
    model: position === undefined ? part.provider.model : part.provider.illustrationModel,
    attempts: part.attempts,
    errorCode: part.errorCode,
    durationMs: Date.now() - startedAt,
    inputTokens: part.inputTokens,
    outputTokens: part.outputTokens,
  };

  if (part.errorCode) {
    logger.warn("Story part made offline", meta);
  } else {
    logger.info("Story part generated", meta);
  }
}

/**
 * Claims the story and makes its missing parts: the text first, then the illustrations, the first
 * one alone since the others are drawn after it, to look alike. Progress is saved after each part,
 * so a run that dies only loses the part it was making. Provider calls are never made inside a
 * transaction: SQLite has a single connection (see packages/db).
 */
export async function runStory(storyId: string, provider: StoryProvider): Promise<void> {
  const now = new Date();
  // Conditional write: of several simultaneous claims, one only wins.
  const { count } = await prisma.story.updateMany({
    where: {
      id: storyId,
      OR: [
        { status: "PENDING" },
        { status: "RUNNING", OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] },
      ],
    },
    data: { status: "RUNNING", leaseUntil: leaseFrom(now), attempts: { increment: 1 } },
  });

  if (count === 0) {
    return;
  }

  const heartbeat = setInterval(() => {
    prisma.story
      .updateMany({ where: { id: storyId }, data: { leaseUntil: leaseFrom(new Date()) } })
      .catch(() => undefined);
  }, HEARTBEAT_MS);
  heartbeat.unref();

  try {
    const story = await prisma.story.findUniqueOrThrow({
      where: { id: storyId },
      include: { room: { select: { storyTheme: true, storyHook: true } } },
    });
    const pieces = JSON.parse(story.input) as StoryPiece[];
    const budget = new CallBudget(getCallCap(pieces.length) - story.callCount);

    if (story.title === null) {
      const { storyTheme, storyHook } = story.room;
      const theme = isStoryTheme(storyTheme) ? storyTheme : null;
      const hook = isStoryHook(theme, storyHook) ? storyHook : null;
      await composeText(storyId, pieces, { theme, hook }, provider, budget);
    }

    const { artDirection, sections } = await prisma.story.findUniqueOrThrow({
      where: { id: storyId },
      select: {
        artDirection: true,
        sections: {
          select: {
            id: true,
            position: true,
            text: true,
            imagePrompt: true,
            svg: true,
            imageProvider: true,
          },
          orderBy: { position: "asc" },
        },
      },
    });
    const missing = sections.filter((section) => section.svg === null);
    // An offline landscape says nothing of the style: only a real drawing is a reference.
    let reference =
      sections.find(({ svg, imageProvider }) => svg && imageProvider !== offlineProvider.name)
        ?.svg ?? null;

    const draw = async (section: (typeof sections)[number]) => {
      const startedAt = Date.now();
      const context = { artDirection, reference };
      const part = await makePart(provider, budget, (chosen) =>
        chosen.drawIllustration(section, context),
      );

      await prisma.$transaction([
        prisma.storySection.update({
          where: { id: section.id },
          data: {
            svg: part.value,
            imageProvider: part.provider.name,
            imageAttempts: { increment: part.attempts },
            imageErrorCode: part.errorCode,
          },
        }),
        prisma.story.update({ where: { id: storyId }, data: usage(part, new Date()) }),
      ]);
      logPart(storyId, part, startedAt, section.position);
      if (part.provider !== offlineProvider) {
        reference ??= part.value;
      }
    };

    if (!reference && missing.length > 0) {
      await draw(missing.shift()!);
    }
    await forEachLimited(missing, ILLUSTRATION_CONCURRENCY, draw);

    await prisma.story.update({
      where: { id: storyId },
      data: { status: "DONE", leaseUntil: null, finishedAt: new Date() },
    });
  } finally {
    clearInterval(heartbeat);
  }
}

async function composeText(
  storyId: string,
  pieces: StoryPiece[],
  { theme, hook }: { theme: StoryTheme | null; hook: string | null },
  provider: StoryProvider,
  budget: CallBudget,
): Promise<void> {
  const startedAt = Date.now();
  const part = await makePart(provider, budget, (chosen) =>
    chosen.composeStory(pieces, theme, hook),
  );

  await prisma.$transaction(async (tx) => {
    // A retry composes the text again: its sections replace the previous ones.
    await tx.storySection.deleteMany({ where: { storyId } });
    await tx.storySection.createMany({
      data: pieces.map((piece, index) => ({
        storyId,
        position: index + 1,
        roundNumber: piece.roundNumber,
        submissionId: piece.submissionId,
        author: piece.author,
        text: part.value.sections[index]!.text,
        imagePrompt: part.value.sections[index]!.imagePrompt,
      })),
    });
    await tx.story.update({
      where: { id: storyId },
      data: {
        title: part.value.title,
        artDirection: part.value.artDirection,
        provider: part.provider.name,
        model: part.provider.model,
        errorCode: part.errorCode,
        ...usage(part, new Date()),
      },
    });
  });
  logPart(storyId, part, startedAt);
}
