import { NextResponse } from "next/server";
import DesktopDevice from "@/models/DesktopDevice";
import DesktopNowPlaying from "@/models/DesktopNowPlaying";
import { getSessionUser } from "@/lib/auth-helpers";
import { NO_STORE, connectDb } from "@/lib/desktop-auth";

export const dynamic = "force-dynamic";

// GET : ordinateurs autorisés à utiliser Twichify Desktop avec le compte connecté.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401, headers: NO_STORE });

  try {
    await connectDb();
    const [devices, current] = await Promise.all([
      DesktopDevice.find({ user: user._id }, "name appVersion createdAt lastSeenAt").sort({ createdAt: -1 }).lean(),
      DesktopNowPlaying.aggregate([
        { $match: { user: user._id } },
        {
          $project: {
            title: 1,
            artist: 1,
            isPlaying: 1,
            updatedAt: 1,
            elapsedMs: {
              $cond: [
                { $gte: ["$$NOW", "$updatedAt"] },
                { $subtract: ["$$NOW", "$updatedAt"] },
                0,
              ],
            },
          },
        },
        { $limit: 1 },
      ]).then((rows) => rows[0] ?? null),
    ]);
    const nowPlaying = current && current.elapsedMs < 15_000
      ? {
          title: current.title,
          artist: current.artist,
          isPlaying: current.isPlaying,
          updatedAt: current.updatedAt,
        }
      : null;

    return NextResponse.json(
      {
        devices: devices.map((d) => ({
          id: String(d._id),
          name: d.name,
          appVersion: d.appVersion || null,
          createdAt: d.createdAt,
          lastSeenAt: d.lastSeenAt ?? null,
        })),
        nowPlaying,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error("Erreur liste des ordinateurs Desktop:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500, headers: NO_STORE });
  }
}
