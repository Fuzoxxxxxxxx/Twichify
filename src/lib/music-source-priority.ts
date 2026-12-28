export const MUSIC_SOURCES = [
  {
    id: "desktop",
    label: "Twichify Desktop",
    description: "La musique détectée sur tes ordinateurs autorisés.",
  },
  {
    id: "spotify",
    label: "Spotify",
    description: "La musique du compte Spotify relié.",
  },
] as const;

export type MusicSourceId = (typeof MUSIC_SOURCES)[number]["id"];

const MUSIC_SOURCE_IDS = new Set<string>(MUSIC_SOURCES.map((source) => source.id));

function isMusicSourceId(value: unknown): value is MusicSourceId {
  return typeof value === "string" && MUSIC_SOURCE_IDS.has(value);
}

export function normalizeMusicSourcePriority(value: unknown): MusicSourceId[] {
  const requested = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const order: MusicSourceId[] = [];

  for (const source of requested) {
    if (isMusicSourceId(source) && !order.includes(source)) order.push(source);
  }

  for (const { id } of MUSIC_SOURCES) {
    if (!order.includes(id)) order.push(id);
  }

  return order;
}
