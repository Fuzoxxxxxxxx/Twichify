import { NextResponse } from "next/server";
import mongoose from "mongoose";
import User from "@/models/User";
import { getRequestUser } from "@/lib/auth-helpers";
import { isValidFontId, DEFAULT_FONT_ID } from "@/lib/widget-fonts";
import { normalizeMusicSourcePriority } from "@/lib/music-source-priority";

// Accepte la session web (dashboard) OU le jeton d'un ordinateur Twichify Desktop.
export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  try {
    // On récupère TOUTES les clés envoyées par le Dashboard (ajout de enableBlurBg)
    const { 
      layout, 
      sourcePriority,
      fontFamily, 
      showCover, 
      showProgress, 
      showTimestamp, 
      showArtist, 
      isRotating, 
      enableGlow,
      enableBlurBg, // <--- Nouveau paramètre
      accentColor, 
      borderRadius, 
      bgOpacity,
      blurAmount,
      showEqualizer,
      autoHide,
      autoHideSeconds,
      animationStyle,
      animationSpeed,
      trackChangeAnimation,
      glowPulse,
    } = await req.json();

    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(process.env.DATABASE_URL!);
    }

    // On met à jour l'objet widgetSettings
    // Utiliser $set sur l'objet parent ou champ par champ assure la persistance
    await User.findOneAndUpdate(
      { _id: user._id },
      { 
        $set: { 
          "widgetSettings.sourcePriority": normalizeMusicSourcePriority(sourcePriority),
          "widgetSettings.layout": layout,
          "widgetSettings.fontFamily": isValidFontId(fontFamily) ? fontFamily : DEFAULT_FONT_ID,
          "widgetSettings.showCover": showCover,
          "widgetSettings.showProgress": showProgress,
          "widgetSettings.showTimestamp": showTimestamp,
          "widgetSettings.showArtist": showArtist,
          "widgetSettings.isRotating": isRotating,
          "widgetSettings.enableGlow": enableGlow,
          "widgetSettings.enableBlurBg": enableBlurBg, 
          "widgetSettings.accentColor": accentColor,
          "widgetSettings.borderRadius": borderRadius,
          "widgetSettings.bgOpacity": bgOpacity,
          "widgetSettings.blurAmount": blurAmount,
          "widgetSettings.showEqualizer": showEqualizer,
          "widgetSettings.autoHide": autoHide,
          "widgetSettings.autoHideSeconds": autoHideSeconds,
          "widgetSettings.animationStyle": ["expand", "reveal", "slide", "fade", "pop"].includes(animationStyle) ? animationStyle : "expand",
          "widgetSettings.animationSpeed": ["slow", "normal", "fast"].includes(animationSpeed) ? animationSpeed : "normal",
          "widgetSettings.trackChangeAnimation": trackChangeAnimation !== false,
          "widgetSettings.glowPulse": !!glowPulse,
        } 
      },
      { upsert: true, new: true }
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Erreur API Design:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}