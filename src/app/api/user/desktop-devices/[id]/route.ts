import { NextResponse } from "next/server";
import mongoose from "mongoose";
import DesktopDevice from "@/models/DesktopDevice";
import { getSessionUser } from "@/lib/auth-helpers";
import { NO_STORE, connectDb, isSameOrigin } from "@/lib/desktop-auth";

export const dynamic = "force-dynamic";

// DELETE : révoque un ordinateur. Son jeton cesse de fonctionner immédiatement (l'application repasse par l'écran de connexion).
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "Origine refusée" }, { status: 403, headers: NO_STORE });

  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401, headers: NO_STORE });

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Ordinateur introuvable" }, { status: 404, headers: NO_STORE });
  }

  try {
    await connectDb();
    // Filtré sur l'utilisateur : on ne peut révoquer que ses propres ordinateurs.
    const result = await DesktopDevice.deleteOne({ _id: id, user: user._id });
    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "Ordinateur introuvable" }, { status: 404, headers: NO_STORE });
    }
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    console.error("Erreur révocation ordinateur Desktop:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500, headers: NO_STORE });
  }
}
