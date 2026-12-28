import { NextResponse } from "next/server";
import DesktopAuthRequest from "@/models/DesktopAuthRequest";
import DesktopDevice from "@/models/DesktopDevice";
import { getSessionUser } from "@/lib/auth-helpers";
import {
  MAX_DEVICES_PER_USER,
  NO_STORE,
  REQUEST_ID_PATTERN,
  connectDb,
  generateDeviceToken,
  isSameOrigin,
  sha256,
} from "@/lib/desktop-auth";

export const dynamic = "force-dynamic";

// GET ?id=<requestId> : détails d'une demande de connexion, pour la page /desktop/authorize (utilisateur connecté au site).
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401, headers: NO_STORE });

  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!REQUEST_ID_PATTERN.test(id)) {
    return NextResponse.json({ error: "Demande introuvable" }, { status: 404, headers: NO_STORE });
  }

  try {
    await connectDb();
    const request = await DesktopAuthRequest.findOne(
      { requestId: id, expiresAt: { $gt: new Date() } },
      "deviceName appVersion userCode status expiresAt"
    );
    if (!request) return NextResponse.json({ error: "Demande introuvable ou expirée" }, { status: 404, headers: NO_STORE });

    return NextResponse.json(
      {
        deviceName: request.deviceName,
        appVersion: request.appVersion,
        userCode: request.userCode,
        status: request.status,
        expiresAt: request.expiresAt,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error("Erreur lecture demande Desktop:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500, headers: NO_STORE });
  }
}

// POST : l'utilisateur approuve ou refuse la demande. Corps : { requestId, decision: "approve" | "deny" }.
// L'approbation crée l'ordinateur autorisé (DesktopDevice) et dépose le jeton pour l'application, qui le récupère via /poll.
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "Origine refusée" }, { status: 403, headers: NO_STORE });

  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401, headers: NO_STORE });

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400, headers: NO_STORE });
  }

  const requestId = typeof body.requestId === "string" ? body.requestId : "";
  const decision = body.decision;
  if (!REQUEST_ID_PATTERN.test(requestId) || (decision !== "approve" && decision !== "deny")) {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400, headers: NO_STORE });
  }

  try {
    await connectDb();
    const now = new Date();

    if (decision === "deny") {
      const denied = await DesktopAuthRequest.findOneAndUpdate(
        { requestId, status: "pending", expiresAt: { $gt: now } },
        { $set: { status: "denied" } }
      );
      if (!denied) return NextResponse.json({ error: "Demande introuvable ou déjà traitée" }, { status: 404, headers: NO_STORE });
      return NextResponse.json({ status: "denied" }, { headers: NO_STORE });
    }

    const deviceCount = await DesktopDevice.countDocuments({ user: user._id });
    if (deviceCount >= MAX_DEVICES_PER_USER) {
      return NextResponse.json(
        { error: `Limite de ${MAX_DEVICES_PER_USER} ordinateurs atteinte. Révoque-en un depuis ton compte avant d'en ajouter un.` },
        { status: 409, headers: NO_STORE }
      );
    }

    // On « réserve » la demande d'abord (atomique) : deux clics ou deux onglets ne peuvent pas créer deux appareils.
    const claimed = await DesktopAuthRequest.findOneAndUpdate(
      { requestId, status: "pending", expiresAt: { $gt: now } },
      { $set: { status: "approved", user: user._id } },
      { new: true }
    );
    if (!claimed) return NextResponse.json({ error: "Demande introuvable ou déjà traitée" }, { status: 404, headers: NO_STORE });

    try {
      const token = generateDeviceToken();
      await DesktopDevice.create({
        user: user._id,
        name: claimed.deviceName,
        tokenHash: sha256(token),
        appVersion: claimed.appVersion,
      });
      await DesktopAuthRequest.updateOne({ requestId }, { $set: { deviceToken: token } });
    } catch (error) {
      await DesktopAuthRequest.updateOne({ requestId }, { $set: { status: "denied", deviceToken: null } }).catch(() => {});
      throw error;
    }

    return NextResponse.json({ status: "approved" }, { headers: NO_STORE });
  } catch (error) {
    console.error("Erreur décision connexion Desktop:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500, headers: NO_STORE });
  }
}
