import crypto from "crypto";
import TrackCover from "@/models/TrackCover";

const MAX_COVER_LENGTH = 100_000;
const COVER_PATTERN = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

/** Enregistre la miniature d'un morceau et renvoie son URL (null si l'image est absente ou invalide). */
export async function saveCover(user: unknown, title: string, artist: string, data: unknown): Promise<string | null> {
  if (typeof data !== "string" || data.length > MAX_COVER_LENGTH || !COVER_PATTERN.test(data)) return null;

  const trackHash = crypto.createHash("sha256").update(`${title}|${artist}`.toLowerCase()).digest("hex");

  const cover = await TrackCover.findOneAndUpdate(
    { user, trackHash },
    { $set: { data, usedAt: new Date() }, $setOnInsert: { key: crypto.randomBytes(16).toString("hex") } },
    { upsert: true, new: true, projection: { key: 1 } }
  );

  return `/api/covers/${cover.key}`;
}
