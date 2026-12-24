import { NextResponse } from "next/server";
import { NO_STORE, authenticateDesktop, siteOrigin } from "@/lib/desktop-auth";
import { ensureWidgetToken } from "@/lib/widget-token";

export const dynamic = "force-dynamic";

// GET : liens des vrais widgets de l'utilisateur lié à cet ordinateur (Authorization: Bearer tfd_…).
// Même jeton que sur le dashboard (/api/user/widget-token) : régénérer le lien sur le site invalide ces liens aussi.
export async function GET(req: Request) {
  const auth = await authenticateDesktop(req);
  if (!auth) return NextResponse.json({ error: "Non autorisé" }, { status: 401, headers: NO_STORE });

  try {
    const token = await ensureWidgetToken(auth.user._id.toString());
    if (!token) return NextResponse.json({ error: "Erreur serveur" }, { status: 500, headers: NO_STORE });

    const origin = siteOrigin(req);

    return NextResponse.json(
      {
        urls: {
          music: `${origin}/widget/${token}`,
          chat: `${origin}/widget/chat/${token}`,
          banner: `${origin}/widget/banner/${token}`,
        },
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error("Erreur liens widgets Desktop:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500, headers: NO_STORE });
  }
}
