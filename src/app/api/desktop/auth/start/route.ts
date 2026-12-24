import { NextResponse } from "next/server";
import DesktopAuthRequest from "@/models/DesktopAuthRequest";
import {
  MAX_REQUESTS_PER_IP,
  NO_STORE,
  REQUEST_TTL_MS,
  cleanText,
  clientIpHash,
  connectDb,
  generatePollSecret,
  generateRequestId,
  generateUserCode,
  sha256,
  siteOrigin,
} from "@/lib/desktop-auth";

export const dynamic = "force-dynamic";

// POST : l'application Desktop démarre une demande de connexion.
// Corps : { deviceName?, appVersion? }. Route publique (l'application n'est pas encore connectée) : le nombre de demandes
// par adresse IP est limité, et chaque demande expire au bout de 10 minutes.
export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    // corps absent ou invalide : valeurs par défaut
  }

  const deviceName = cleanText(body?.deviceName, 60) || "Ordinateur Windows";
  const appVersion = cleanText(body?.appVersion, 20);

  try {
    await connectDb();

    const ipHash = clientIpHash(req);
    const recent = await DesktopAuthRequest.countDocuments({
      ipHash,
      createdAt: { $gte: new Date(Date.now() - REQUEST_TTL_MS) },
    });
    if (recent >= MAX_REQUESTS_PER_IP) {
      return NextResponse.json({ error: "Trop de tentatives. Réessaie dans quelques minutes." }, { status: 429, headers: NO_STORE });
    }

    const requestId = generateRequestId();
    const pollSecret = generatePollSecret();
    const userCode = generateUserCode();
    const expiresAt = new Date(Date.now() + REQUEST_TTL_MS);

    await DesktopAuthRequest.create({
      requestId,
      pollSecretHash: sha256(pollSecret),
      userCode,
      deviceName,
      appVersion,
      ipHash,
      expiresAt,
    });

    return NextResponse.json(
      {
        requestId,
        pollSecret,
        userCode,
        verificationUrl: `${siteOrigin(req)}/desktop/authorize?request=${requestId}`,
        expiresAt: expiresAt.toISOString(),
        intervalSeconds: 2,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error("Erreur démarrage connexion Desktop:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500, headers: NO_STORE });
  }
}
