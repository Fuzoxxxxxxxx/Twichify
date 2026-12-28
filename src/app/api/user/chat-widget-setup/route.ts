import { NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth-helpers";
import mongoose from "mongoose";
import User from "@/models/User";
import { isValidFontId, DEFAULT_FONT_ID } from "@/lib/widget-fonts";
import { sanitizeBotList } from "@/lib/known-bots";

// Accepte la session web (dashboard) OU le jeton d'un ordinateur Twichify Desktop.
export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  try {
    // On récupère les paramètres envoyés par le Dashboard pour le widget chat
    const { 
      theme,
      fontFamily,
      fontSize,
      showBadges,
      hideBots,
      hideCommands,
      animation,
      maxMessages,
      position,
      widgetWidth,
      showTimestamps,
      showColors,
      compactMode,
      charLimit,
      roleHighlights,
      moderationWords,
      moderationMode,
      messageLifetime,
      ignoredUsers,
      hiddenBots,
      showReplies,
      highlightFirstMessage,
    } = await req.json();

    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(process.env.DATABASE_URL!);
    }

    // On met à jour l'objet chatWidgetSettings
    await User.findOneAndUpdate(
      { _id: user._id },
      { 
        $set: { 
          "chatWidgetSettings.theme": theme,
          "chatWidgetSettings.fontFamily": isValidFontId(fontFamily) ? fontFamily : DEFAULT_FONT_ID,
          "chatWidgetSettings.fontSize": fontSize,
          "chatWidgetSettings.showBadges": showBadges,
          "chatWidgetSettings.hideBots": hideBots,
          "chatWidgetSettings.hideCommands": hideCommands,
          "chatWidgetSettings.animation": animation,
          "chatWidgetSettings.maxMessages": maxMessages,
          "chatWidgetSettings.position": position,
          "chatWidgetSettings.widgetWidth": widgetWidth,
          "chatWidgetSettings.showTimestamps": showTimestamps,
          "chatWidgetSettings.showColors": showColors,
          "chatWidgetSettings.compactMode": compactMode,
          "chatWidgetSettings.charLimit": charLimit,
          "chatWidgetSettings.roleHighlights": roleHighlights,
          "chatWidgetSettings.moderationWords": moderationWords,
          "chatWidgetSettings.moderationMode": moderationMode,
          "chatWidgetSettings.messageLifetime": messageLifetime,
          "chatWidgetSettings.ignoredUsers": ignoredUsers,
          // Absent chez un ancien client du dashboard : on ne touche alors pas à la liste enregistrée.
          ...(Array.isArray(hiddenBots) ? { "chatWidgetSettings.hiddenBots": sanitizeBotList(hiddenBots) } : {}),
          "chatWidgetSettings.showReplies": showReplies,
          "chatWidgetSettings.highlightFirstMessage": highlightFirstMessage,
        } 
      },
      { upsert: true, new: true }
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Erreur API Chat Design:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}