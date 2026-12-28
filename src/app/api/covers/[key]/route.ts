import { NextResponse } from "next/server";
import TrackCover from "@/models/TrackCover";
import { connectDb } from "@/lib/desktop-auth";

export const dynamic = "force-dynamic";

/** Pochette d'un morceau, à une adresse aléatoire (non devinable). */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!/^[a-f0-9]{32}$/.test(key)) return new NextResponse(null, { status: 404 });

  await connectDb();
  const cover = await TrackCover.findOne({ key }).select("data");
  if (!cover) return new NextResponse(null, { status: 404 });

  const image = Buffer.from(cover.data.slice(cover.data.indexOf(",") + 1), "base64");
  return new NextResponse(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
