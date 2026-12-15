import { queryKeys, useMutation, useQuery, useQueryClient } from "@fabulo/query";
import type { RoundPhase } from "@fabulo/db";
import type { GameSettings, LocalRoomState } from "./lobby";
import type { LocalModeRole } from "./token";

const POLL_INTERVAL_MS = 1_500;
const REQUEST_TIMEOUT_MS = 10_000;

export type LocalSession = {
  roomCode: string;
  player: { id: string; username: string; role: LocalModeRole };
};

class ApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly code?: string,
  ) {
    super(message);
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/local${path}`, {
    cache: "no-store",
    // A request lost by a phone changing networks must not block the next polls.
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    ...init,
  }).catch(() => {
    throw new ApiError("The server cannot be reached. Check your connection.");
  });

  const payload = response.status === 204 ? undefined : await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(
      payload?.error ?? "Something went wrong. Try again.",
      response.status,
      payload?.code,
    );
  }

  return payload as T;
}

function post<T>(path: string, body?: object, method = "POST"): Promise<T> {
  return api(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
}

function roomPath(roomCode: string): string {
  return `/rooms/${encodeURIComponent(roomCode)}`;
}

function isSignedOut(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

/**
 * The session of this browser. `previous` is the one that just ended against the player's will, if
 * known, and `hasEnded` tells to explain it; neither is set after leaving on purpose.
 */
export function useLocalSession() {
  const { data, error, isPending } = useQuery({
    queryKey: queryKeys.local.session(),
    queryFn: () => api<LocalSession | null>("/session"),
    // Until the server answers, nobody knows whether the player is already in a room.
    retry: (_count, retryError) => !isSignedOut(retryError),
    retryDelay: POLL_INTERVAL_MS,
    // The room state tells when the session ends (see useRoomState).
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  if (!isSignedOut(error)) {
    return { isPending, session: data ?? null, previous: null, hasEnded: false };
  }

  // The last known data is kept on error. Without it, the page was opened with an outdated cookie
  // or, for most visitors, with none.
  const hasEnded = Boolean(data) || (error as ApiError).code === "LOCAL_SESSION_INVALID";
  return { isPending, session: null, previous: data ?? null, hasEnded };
}

/** Polls the room, which also keeps the player online. */
export function useRoomState(roomCode: string) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: queryKeys.local.room(roomCode),
    queryFn: async () => {
      try {
        return await api<LocalRoomState>(roomPath(roomCode));
      } catch (error) {
        if (error instanceof ApiError && [401, 403, 404].includes(error.status ?? 0)) {
          // No longer in this room: the session says where the player is now, if anywhere.
          void queryClient.invalidateQueries({ queryKey: queryKeys.local.session() });
        }
        throw error;
      }
    },
    refetchInterval: POLL_INTERVAL_MS,
    // Phones throttle or pause background timers: poll as long as possible, and catch up on return.
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    // The next poll is the retry; the last known state stays on screen meanwhile.
    retry: false,
    gcTime: 0,
  });
}

/** Creates a room, or joins one when a room code is given. */
export function useEnterRoom() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ roomCode, username }: { roomCode?: string; username: string }) =>
      post<LocalSession>(roomCode ? `${roomPath(roomCode)}/claim-username` : "/rooms", {
        username,
      }),
    onSuccess: (session) => queryClient.setQueryData(queryKeys.local.session(), session),
  });
}

/** Closes the room for the host, leaves it for the others. */
export function useExitRoom({ roomCode, player }: LocalSession) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.local.session();

  return useMutation({
    mutationFn: () =>
      post<void>(`${roomPath(roomCode)}/${player.role === "HOST" ? "close" : "leave"}`),
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, null);
    },
  });
}

/**
 * A mutation answered with the new room state, shown at once. On error the state is read again,
 * which undoes an optimistic change and catches up with a phase that ended meanwhile.
 */
function useRoomMutation<TVariables>(
  roomCode: string,
  request: (variables: TVariables) => Promise<LocalRoomState>,
  optimistic?: (room: LocalRoomState, variables: TVariables) => LocalRoomState,
) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.local.room(roomCode);

  return useMutation({
    mutationFn: request,
    onMutate: async (variables) => {
      if (optimistic) {
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<LocalRoomState>(
          queryKey,
          (room) => room && optimistic(room, variables),
        );
      }
    },
    onSuccess: async (room) => {
      // A poll sent before the change would bring the previous state back for a moment.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, room);
    },
    onError: () => queryClient.invalidateQueries({ queryKey }),
  });
}

/** The message to show for a failed request, if any. */
export function errorMessage(error: Error | null): string | undefined {
  // The phase ended before the request arrived: the state read again tells what comes next.
  return error instanceof ApiError && error.code === "WRONG_PHASE" ? undefined : error?.message;
}

export function useStartGame(roomCode: string) {
  return useRoomMutation(roomCode, (settings: GameSettings) =>
    post<LocalRoomState>(`${roomPath(roomCode)}/start`, settings),
  );
}

export function useSetReady({ roomCode, player }: LocalSession) {
  return useRoomMutation(
    roomCode,
    (ready: boolean) => post<LocalRoomState>(`${roomPath(roomCode)}/ready`, { ready }),
    (room, ready) => ({
      ...room,
      players: room.players.map((other) =>
        other.id === player.id ? { ...other, isReady: ready } : other,
      ),
    }),
  );
}

export function useSaveSubmission(roomCode: string) {
  return useRoomMutation(
    roomCode,
    (submission: { roundNumber: number; text: string; final: boolean }) =>
      post<LocalRoomState>(`${roomPath(roomCode)}/submission`, submission, "PUT"),
  );
}

export function useVote(roomCode: string) {
  return useRoomMutation(roomCode, (vote: { roundNumber: number; submissionId: string }) =>
    post<LocalRoomState>(`${roomPath(roomCode)}/vote`, vote),
  );
}

/** Carries the round and phase the host is looking at, so that a late click changes nothing. */
export function useControlRound(roomCode: string) {
  return useRoomMutation(
    roomCode,
    (control: { action: "pause" | "resume" | "skip"; roundNumber: number; phase: RoundPhase }) =>
      post<LocalRoomState>(`${roomPath(roomCode)}/control`, control),
  );
}

/** Generates again the parts of the final story that were made offline after a failure. */
export function useRetryStory(roomCode: string) {
  return useRoomMutation<void>(roomCode, () =>
    post<LocalRoomState>(`${roomPath(roomCode)}/story/retry`),
  );
}
