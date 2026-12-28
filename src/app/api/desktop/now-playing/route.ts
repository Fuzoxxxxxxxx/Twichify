import { NextResponse } from "next/server";
import DesktopNowPlaying from "@/models/DesktopNowPlaying";
import { authenticateDesktop, cleanText, NO_STORE } from "@/lib/desktop-auth";

export const dynamic = "force-dynamic";

const MAX_BODY_LENGTH = 130_000;
const MAX_COVER_LENGTH = 100_000;
const MAX_DURATION_MS = 24 * 60 * 60 * 1000;
const COVER_PATTERN = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

const toMs = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(MAX_DURATION_MS, Math.max(0, Math.round(value))) : 0;

const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

/** Reçoit la musique en cours de Twichify Desktop. `{ active: false }` rend la main à l'API Spotify. */
export async function POST(req: Request) {
  const auth = await authenticateDesktop(req);
  if (!auth) return reply({ error: "Non autorisé." }, 401);

  const raw = await req.text();
  if (raw.length > MAX_BODY_LENGTH) return reply({ error: "Données trop volumineuses." }, 413);

  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({ error: "Données invalides." }, 400);
  }

  const user = auth.user._id;

  if (body?.active === false) {
    await DesktopNowPlaying.deleteOne({ user });
    return reply({ ok: true });
  }

  const title = cleanText(body?.title, 300);
  if (!title) return reply({ error: "Titre manquant." }, 400);

  const artist = cleanText(body.artist, 300);
  const cover =
    typeof body.cover === "string" && body.cover.length <= MAX_COVER_LENGTH && COVER_PATTERN.test(body.cover)
      ? body.cover
      : null;

  const album = cleanText(body.album, 300);
  const previous = await DesktopNowPlaying.findOne({ user }).select("title artist album cover");
  const sameTrack =
    previous &&
    previous.title === title &&
    previous.artist === artist &&
    previous.album === album;

  await DesktopNowPlaying.updateOne(
    { user },
    {
      $set: {
        title,
        artist,
        album,
        cover: cover ?? (sameTrack ? previous.cover : null),
        isPlaying: body.isPlaying === true,
        positionMs: toMs(body.positionMs),
        durationMs: toMs(body.durationMs),
      },
      $currentDate: { updatedAt: true },
    },
    { upsert: true }
  );

  return reply({ ok: true });
}
