import { NextResponse } from "next/server";
import User from "@/models/User";
import TrackHistory from "@/models/TrackHistory";
import { authenticateDesktop, cleanText, NO_STORE } from "@/lib/desktop-auth";
import { setLastCompletedTrackIfNewer } from "@/lib/listening-stats";
import { saveCover } from "@/lib/track-cover";

export const dynamic = "force-dynamic";

const MAX_BODY_LENGTH = 2_500_000;
const MAX_ITEMS = 20;
const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_MS = 180 * DAY_MS;
const MATCH_MARGIN_MS = 90_000;

const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/**
 * Reçoit les écoutes de l'historique local de Twichify Desktop.
 * Une écoute déjà comptée par le widget (même titre, même moment) est complétée au lieu d'être dupliquée.
 * Renvoyer un même lot est sans effet.
 */
export async function POST(req: Request) {
  const auth = await authenticateDesktop(req);
  if (!auth) return reply({ error: "Non autorisé." }, 401);

  const raw = await req.text();
  if (raw.length > MAX_BODY_LENGTH) return reply({ error: "Données trop volumineuses." }, 413);

  let listens: any;
  try {
    listens = JSON.parse(raw)?.listens;
  } catch {
    return reply({ error: "Données invalides." }, 400);
  }
  if (!Array.isArray(listens) || listens.length > MAX_ITEMS) return reply({ error: "Données invalides." }, 400);

  const user = auth.user._id;
  const now = Date.now();

  for (const listen of listens) {
    const title = cleanText(listen?.title, 300);
    const artist = cleanText(listen?.artist, 300) || "Artiste inconnu";
    const { startedMs, endedMs, listenedMs } = listen ?? {};

    if (!title || !isNumber(startedMs) || !isNumber(endedMs) || !isNumber(listenedMs)) continue;
    if (startedMs < now - RETENTION_MS || startedMs > now + DAY_MS || endedMs < startedMs) continue;

    const msPlayed = Math.min(DAY_MS, Math.max(0, Math.round(listenedMs)));
    const albumImageUrl = await saveCover(user, title, artist, listen.cover);

    const existing =
      (await TrackHistory.findOne({ user, desktopStartedMs: startedMs })) ??
      (await TrackHistory.findOne({
        user,
        title,
        desktopStartedMs: null,
        playedAt: { $gte: new Date(startedMs - MATCH_MARGIN_MS), $lte: new Date(endedMs + MATCH_MARGIN_MS) },
      }).sort({ playedAt: 1 }));

    if (existing) {
      await TrackHistory.updateOne(
        { _id: existing._id },
        {
          $set: { desktopStartedMs: startedMs, ...(!existing.albumImageUrl && albumImageUrl && { albumImageUrl }) },
          $max: { msPlayed },
        }
      );
      await setLastCompletedTrackIfNewer(user, {
        title,
        artist,
        albumImageUrl: existing.albumImageUrl || albumImageUrl,
        playedAt: existing.playedAt,
      });
      continue;
    }

    await TrackHistory.create({
      user,
      title,
      artist,
      albumImageUrl,
      playedAt: new Date(startedMs),
      msPlayed,
      desktopStartedMs: startedMs,
    });
    await User.updateOne(
      { _id: user },
      { $inc: { "listeningStats.totalMsListened": msPlayed, "listeningStats.totalTracksPlayed": 1 } }
    );
    await setLastCompletedTrackIfNewer(user, {
      title,
      artist,
      albumImageUrl,
      playedAt: new Date(startedMs),
    });
  }

  return reply({ ok: true });
}
