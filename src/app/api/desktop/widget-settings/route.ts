import { NextResponse } from "next/server";
import { NO_STORE, authenticateDesktop } from "@/lib/desktop-auth";
import { ALL_FONTS, FONT_CATEGORY_LABELS } from "@/lib/widget-fonts";
import User from "@/models/User";
import { BRAND_ICONS } from "@/lib/info-banner-icons";
import { INFO_BANNER_LIMITS, INFO_BANNER_PRESETS, brandMessageStyle, sanitizeInfoBanner } from "@/lib/info-banner";

export const dynamic = "force-dynamic";

// Réglages du widget musique que Desktop sait afficher et modifier. L'écriture passe par la route existante
// POST /api/user/design-setup (même validation que le dashboard) : cette route ne fait que la lecture.
const MUSIC_KEYS = [
  "sourcePriority",
  "layout",
  "fontFamily",
  "showCover",
  "showProgress",
  "showTimestamp",
  "showArtist",
  "isRotating",
  "enableGlow",
  "enableBlurBg",
  "accentColor",
  "borderRadius",
  "bgOpacity",
  "blurAmount",
  "showEqualizer",
  "autoHide",
  "autoHideSeconds",
  "animationStyle",
  "animationSpeed",
  "trackChangeAnimation",
  "glowPulse",
] as const;

// GET : réglages actuels du widget musique + polices disponibles (Authorization: Bearer tfd_…).
export async function GET(req: Request) {
  const auth = await authenticateDesktop(req);
  if (!auth) return NextResponse.json({ error: "Non autorisé" }, { status: 401, headers: NO_STORE });

  const stored = (auth.user.toObject().widgetSettings ?? {}) as Record<string, unknown>;

  const music: Record<string, unknown> = {};
  for (const key of MUSIC_KEYS) {
    if (stored[key] !== undefined) music[key] = stored[key];
  }

  // Le bandeau est exclu du modèle par défaut (logos) : lecture explicite.
  const bannerDoc = await User.findById(auth.user._id).select("+bannerWidgetSettings").lean<any>();

  return NextResponse.json(
    {
      music,
      banner: sanitizeInfoBanner(bannerDoc?.bannerWidgetSettings),
      bannerOptions: {
        limits: INFO_BANNER_LIMITS,
        presets: INFO_BANNER_PRESETS,
        icons: BRAND_ICONS.map(({ id, label }) => ({ id, label, style: brandMessageStyle(id) })),
      },
      chat: auth.user.toObject().chatWidgetSettings ?? {},
      fonts: ALL_FONTS.map(({ id, label, category }) => ({ id, label, category })),
      categories: FONT_CATEGORY_LABELS,
    },
    { headers: NO_STORE }
  );
}
