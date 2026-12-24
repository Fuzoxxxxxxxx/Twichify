import { NextResponse } from "next/server";
import DesktopAuthRequest from "@/models/DesktopAuthRequest";
import User from "@/models/User";
import { NO_STORE, POLL_SECRET_PATTERN, REQUEST_ID_PATTERN, connectDb, sha256 } from "@/lib/desktop-auth";

export const dynamic = "force-dynamic";

// POST : l'application Desktop interroge sa demande. Corps : { requestId, pollSecret }.
// Réponses : { status: "pending" } | { status: "denied" } | { status: "expired" }
//          | { status: "approved", token, user: { name, image } } (une seule fois : la demande est supprimée à la remise du jeton).
export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400, headers: NO_STORE });
  }

  const requestId = typeof body.requestId === "string" ? body.requestId : "";
  const pollSecret = typeof body.pollSecret === "string" ? body.pollSecret : "";
  if (!REQUEST_ID_PATTERN.test(requestId) || !POLL_SECRET_PATTERN.test(pollSecret)) {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400, headers: NO_STORE });
  }

  try {
    await connectDb();
    const pollSecretHash = sha256(pollSecret);

    // Remise du jeton : lecture ET suppression atomiques, pour qu'il ne soit jamais délivré deux fois.
    const approved = await DesktopAuthRequest.findOneAndDelete({
      requestId,
      pollSecretHash,
      status: "approved",
      deviceToken: { $ne: null },
      expiresAt: { $gt: new Date() },
    });

    if (approved?.deviceToken) {
      const user = await User.findById(approved.user, "name image");
      return NextResponse.json(
        { status: "approved", token: approved.deviceToken, user: { name: user?.name ?? null, image: user?.image ?? null } },
        { headers: NO_STORE }
      );
    }

    const pending = await DesktopAuthRequest.findOne({ requestId, pollSecretHash }, "status expiresAt");
    if (!pending || new Date(pending.expiresAt).getTime() <= Date.now()) {
      return NextResponse.json({ status: "expired" }, { headers: NO_STORE });
    }

    if (pending.status === "denied") {
      await DesktopAuthRequest.deleteOne({ requestId, pollSecretHash });
      return NextResponse.json({ status: "denied" }, { headers: NO_STORE });
    }

    return NextResponse.json({ status: "pending" }, { headers: NO_STORE });
  } catch (error) {
    console.error("Erreur poll connexion Desktop:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500, headers: NO_STORE });
  }
}
