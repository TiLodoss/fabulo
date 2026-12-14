// Query key factories — keys are added alongside each feature.
// Pattern: { feature: { all: () => [...], detail: (id) => [...] } }
export const queryKeys = {
  local: {
    session: () => ["local", "session"],
    room: (roomCode: string) => ["local", "room", roomCode],
  },
} as const;
