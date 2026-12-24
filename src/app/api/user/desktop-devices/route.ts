import { NextResponse } from "next/server";
import DesktopDevice from "@/models/DesktopDevice";
import { getSessionUser } from "@/lib/auth-helpers";
import { NO_STORE, connectDb } from "@/lib/desktop-auth";

export const dynamic = "force-dynamic";

// GET : ordinateurs autorisés à utiliser Twichify Desktop avec le compte connecté.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401, headers: NO_STORE });

  try {
    await connectDb();
    const devices = await DesktopDevice.find({ user: user._id }, "name appVersion createdAt lastSeenAt").sort({ createdAt: -1 }).lean();

    return NextResponse.json(
      {
        devices: devices.map((d) => ({
          id: String(d._id),
          name: d.name,
          appVersion: d.appVersion || null,
          createdAt: d.createdAt,
          lastSeenAt: d.lastSeenAt ?? null,
        })),
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error("Erreur liste des ordinateurs Desktop:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500, headers: NO_STORE });
  }
}
