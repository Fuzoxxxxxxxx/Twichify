import { NextResponse } from "next/server";
import DesktopDevice from "@/models/DesktopDevice";
import { NO_STORE, authenticateDesktop } from "@/lib/desktop-auth";

export const dynamic = "force-dynamic";

// GET : identité liée au jeton de l'ordinateur (Authorization: Bearer tfd_…).
// 401 si le jeton est inconnu ou a été révoqué depuis le dashboard : l'application doit alors repasser par l'écran de connexion.
export async function GET(req: Request) {
  const auth = await authenticateDesktop(req);
  if (!auth) return NextResponse.json({ error: "Non autorisé" }, { status: 401, headers: NO_STORE });

  const { user, device } = auth;

  return NextResponse.json(
    {
      user: { id: user._id.toString(), name: user.name ?? null, image: user.image ?? null, role: user.role },
      device: { id: device._id.toString(), name: device.name },
    },
    { headers: NO_STORE }
  );
}

// DELETE : déconnexion volontaire depuis l'application. L'ordinateur est retiré des appareils autorisés et le jeton cesse de fonctionner.
export async function DELETE(req: Request) {
  const auth = await authenticateDesktop(req);
  if (!auth) return NextResponse.json({ error: "Non autorisé" }, { status: 401, headers: NO_STORE });

  try {
    await DesktopDevice.deleteOne({ _id: auth.device._id });
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    console.error("Erreur déconnexion Desktop:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500, headers: NO_STORE });
  }
}
