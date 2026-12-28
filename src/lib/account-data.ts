import mongoose from "mongoose";
import { ObjectId } from "mongodb";
import clientPromise from "@/lib/mongodb";
import User from "@/models/User";
import SupportTicket from "@/models/SupportTicket";
import Idea from "@/models/Idea";
import IdeaComment from "@/models/IdeaComment";
import TrackHistory from "@/models/TrackHistory";
import FollowerTracking from "@/models/FollowerTracking";
import ChatSession from "@/models/ChatSession";
import NotificationModel from "@/models/Notification";
import TrackCover from "@/models/TrackCover";
import DesktopNowPlaying from "@/models/DesktopNowPlaying";
import DesktopDevice from "@/models/DesktopDevice";
import { decrypt } from "@/lib/crypto";
import { sanitizeInfoBanner } from "@/lib/info-banner";

// Export et suppression des données d'un utilisateur (RGPD : droit d'accès, de portabilité et d'effacement).

const DELETED_ID = "deleted";
const DELETED_LABEL = "Utilisateur supprimé";

async function ensureDb() {
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(process.env.DATABASE_URL!);
  }
}

function safeDecrypt(value: string | null | undefined): string | null {
  try {
    return decrypt(value);
  } catch (e) {
    return null;
  }
}

/**
 * Rassemble toutes les données personnelles d'un utilisateur dans un objet JSON portable.
 * Ne contient jamais de secret : ni Client Secret Spotify, ni refresh token, ni jeton Twitch.
 */
export async function exportUserData(user: any) {
  await ensureDb();
  const userId = user._id.toString();
  const client = await clientPromise;
  const db = client.db();

  const [accounts, ownTickets, staffTickets, ideas, upvoted, downvoted, historyCount, recentHistory] = await Promise.all([
    db.collection("accounts").find({ userId: new ObjectId(userId) }).toArray(),
    SupportTicket.find({ userId }).lean(),
    SupportTicket.find({ "messages.authorId": userId, userId: { $ne: userId } }).lean(),
    Idea.find({ authorId: userId }).lean(),
    Idea.countDocuments({ upvotes: userId }),
    Idea.countDocuments({ downvotes: userId }),
    TrackHistory.countDocuments({ user: userId }),
    TrackHistory.find({ user: userId }, "title artist playedAt msPlayed").sort({ playedAt: -1 }).limit(500).lean(),
  ]);

  const tracking: any = await FollowerTracking.findOne({ user: userId }, "baselineAt scannedAt followers departures").lean();
  const chatSessionsStored = await ChatSession.countDocuments({ user: userId });
  // Notifications reçues (conservées 90 jours) : incluses dans l'export, comme les autres données rattachées au compte.
  const notifications: any[] = await NotificationModel.find({ userId }).sort({ createdAt: -1 }).limit(500).lean();

  // Commentaires publics sur les idées, et notes internes écrites en tant que staff (contenu de l'utilisateur)
  const [ownComments, ticketNotesTickets, ideaNotesIdeas] = await Promise.all([
    IdeaComment.find({ authorId: userId }).sort({ createdAt: -1 }).lean(),
    SupportTicket.find({ "internalNotes.by.userId": userId }).select("+internalNotes").lean(),
    Idea.find({ "internalNotes.by.userId": userId }).lean(),
  ]);
  const u = user.toObject();

  // Champ exclu par défaut du modèle (il peut contenir des logos personnalisés) : lu explicitement pour l'export.
  const bannerDoc: any = await User.findById(userId).select("+bannerWidgetSettings").lean();
  return {
    exportedAt: new Date().toISOString(),
    notice:
      "Export de tes données personnelles stockées par Twichify. Les secrets (Client Secret Spotify, refresh token, jetons Twitch) ne sont jamais inclus.",
    account: {
      id: userId,
      name: u.name ?? null,
      email: u.email ?? null,
      image: u.image ?? null,
      role: u.role ?? "user",
      hasAcceptedTerms: !!u.hasAcceptedTerms,
      acceptedTermsAt: u.acceptedTermsAt ?? null,
    },
    linkedAccounts: accounts.map((a: any) => ({
      provider: a.provider,
      providerAccountId: a.providerAccountId,
      type: a.type,
      scope: a.scope ?? null,
    })),
    spotify: {
      connected: !!u.spotifyRefreshToken,
      clientId: safeDecrypt(u.spotifyClientId),
    },
    widgetSettings: u.widgetSettings ?? null,
    chatWidgetSettings: u.chatWidgetSettings ?? null,
    bannerWidgetSettings: bannerDoc?.bannerWidgetSettings ?? null,
    botSettings: u.botSettings ?? null,
    canvasSettings: u.canvasSettings ?? null,
    listeningStats: u.listeningStats ?? null,
    // Historique détaillé : les 500 écoutes les plus récentes (conservé 180 jours au total).
    listeningHistory: {
      totalEntries: historyCount,
      recent: recentHistory.map((h: any) => ({
        title: h.title,
        artist: h.artist,
        playedAt: h.playedAt,
        msPlayed: h.msPlayed,
      })),
    },
    // Suivi des départs de followers (opt-in) : seuls des décomptes sont exportés, la liste elle-même concerne d'autres personnes.
    followerTracking: tracking
      ? {
          enabled: true,
          since: tracking.baselineAt ?? null,
          lastScanAt: tracking.scannedAt ?? null,
          trackedFollowers: (tracking.followers || []).length,
          departuresRecorded: (tracking.departures || []).length,
        }
      : { enabled: false },
    // Statistiques de chat (opt-in) : seuls des décomptes sont exportés, les classements concernent d'autres personnes.
    chatStats: {
      enabled: !!u.chatStats?.enabled,
      enabledAt: u.chatStats?.enabledAt ?? null,
      sessionsStored: chatSessionsStored,
      retentionDays: 90,
    },
    notifications: notifications.map((n: any) => ({
      type: n.type,
      title: n.title,
      body: n.body || "",
      href: n.href ?? null,
      read: !!n.readAt,
      createdAt: n.createdAt,
    })),
    supportTickets: ownTickets.map((t: any) => ({
      id: t._id.toString(),
      subject: t.subject,
      category: t.category,
      status: t.status,
      // Avis donné par le demandeur une fois le ticket clos (null s'il n'a pas répondu).
      satisfaction: t.satisfaction?.rating
        ? { rating: t.satisfaction.rating, comment: t.satisfaction.comment || "", ratedAt: t.satisfaction.ratedAt ?? null }
        : null,
      createdAt: t.createdAt,
      messages: (t.messages || []).map((m: any) => ({
        author: m.authorName,
        role: m.authorRole,
        content: m.content,
        createdAt: m.createdAt,
      })),
    })),
    // Messages écrits dans les tickets d'autres personnes (cas du staff)
    supportRepliesWritten: staffTickets.flatMap((t: any) =>
      (t.messages || [])
        .filter((m: any) => m.authorId === userId)
        .map((m: any) => ({ ticketId: t._id.toString(), content: m.content, createdAt: m.createdAt }))
    ),
    ideas: ideas.map((i: any) => ({
      title: i.title,
      description: i.description,
      category: i.category,
      status: i.status,
      createdAt: i.createdAt,
      upvotes: (i.upvotes || []).length,
      downvotes: (i.downvotes || []).length,
    })),
    votesCast: { upvoted, downvoted },
    ideaComments: ownComments.map((c: any) => ({
      ideaId: c.ideaId,
      content: c.content,
      createdAt: c.createdAt,
    })),
    // Notes internes écrites en tant que membre du staff (visibles uniquement du staff)
    staffNotesWritten: [
      ...ticketNotesTickets.flatMap((t: any) =>
        (t.internalNotes || [])
          .filter((n: any) => n.by?.userId === userId)
          .map((n: any) => ({ on: `ticket ${t._id.toString()}`, text: n.text, createdAt: n.createdAt }))
      ),
      ...ideaNotesIdeas.flatMap((i: any) =>
        (i.internalNotes || [])
          .filter((n: any) => n.by?.userId === userId)
          .map((n: any) => ({ on: `idée ${i._id.toString()}`, text: n.text, createdAt: n.createdAt }))
      ),
    ],
  };
}

/**
 * Supprime définitivement le compte et les données associées :
 *  - jeton Twitch révoqué (au mieux), comptes liés et sessions supprimés ;
 *  - tickets de support supprimés ;
 *  - idées conservées mais anonymisées, votes retirés ;
 *  - le document utilisateur (réglages, jetons Spotify chiffrés, statistiques) supprimé en dernier,
 *    pour qu'une suppression interrompue puisse être relancée.
 */
export async function deleteUserData(user: any) {
  await ensureDb();
  const userId = user._id.toString();
  const objectId = new ObjectId(userId);
  const client = await clientPromise;
  const db = client.db();

  // 1. Révocation du jeton Twitch (best effort : un échec ne bloque pas la suppression)
  try {
    const twitchAccount = await db.collection("accounts").findOne({ userId: objectId, provider: "twitch" });
    const token = twitchAccount?.access_token;
    if (token && process.env.TWITCH_CLIENT_ID) {
      await fetch("https://id.twitch.tv/oauth2/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: process.env.TWITCH_CLIENT_ID, token }),
        signal: AbortSignal.timeout(4000),
      });
    }
  } catch (error) {
    console.error("Révocation du jeton Twitch impossible :", error);
  }

  // 2. Tickets de support : supprimés
  await SupportTicket.deleteMany({ userId });

  // Messages écrits par l'utilisateur dans les tickets d'autres personnes (staff) : anonymisés
  await SupportTicket.updateMany(
    { "messages.authorId": userId },
    { $set: { "messages.$[m].authorId": DELETED_ID, "messages.$[m].authorName": DELETED_LABEL } },
    { arrayFilters: [{ "m.authorId": userId }] }
  );

  // Tickets pris en charge par l'utilisateur : libérés et remis en file d'attente
  await SupportTicket.updateMany(
    { "assignedTo.userId": userId, status: "en_cours" },
    { $set: { status: "en_attente" } }
  );
  await SupportTicket.updateMany(
    { "assignedTo.userId": userId },
    {
      $set: {
        "assignedTo.userId": null,
        "assignedTo.userName": null,
        "assignedTo.role": null,
        "assignedTo.assignedAt": null,
      },
    }
  );

  // Notes internes de tickets signées par ce membre du staff : contenu conservé, signature anonymisée
  await SupportTicket.updateMany(
    { "internalNotes.by.userId": userId },
    { $set: { "internalNotes.$[n].by": { userId: DELETED_ID, name: DELETED_LABEL, role: null } } },
    { arrayFilters: [{ "n.by.userId": userId }] }
  );

  // 3. Idées : conservées (elles appartiennent aussi à la communauté) mais anonymisées, votes retirés
  await Idea.updateMany({ authorId: userId }, { $set: { authorId: DELETED_ID, authorName: DELETED_LABEL } });
  await Idea.updateMany(
    { $or: [{ upvotes: userId }, { downvotes: userId }] },
    { $pull: { upvotes: userId, downvotes: userId } }
  );

  // Commentaires publics : conservés (ils font partie de la discussion) mais anonymisés, sans badge « Équipe »
  await IdeaComment.updateMany(
    { authorId: userId },
    { $set: { authorId: DELETED_ID, authorName: DELETED_LABEL, authorRole: "user" } }
  );

  // 3bis-a. Espace de travail du staff : notes, historique et réponses signés par ce membre sont conservés, signature anonymisée
  const anonymousStaff = { userId: DELETED_ID, name: DELETED_LABEL };
  await Idea.updateMany(
    { "internalNotes.by.userId": userId },
    { $set: { "internalNotes.$[n].by": anonymousStaff } },
    { arrayFilters: [{ "n.by.userId": userId }] }
  );
  await Idea.updateMany(
    { "history.by.userId": userId },
    { $set: { "history.$[h].by": anonymousStaff } },
    { arrayFilters: [{ "h.by.userId": userId }] }
  );
  await Idea.updateMany({ "officialResponse.by.userId": userId }, { $set: { "officialResponse.by": anonymousStaff } });

  // 3bis. Historique d'écoute détaillé : supprimé avec le reste des données personnelles
  await TrackHistory.deleteMany({ user: userId });

  // Twichify Desktop : pochettes, dernier morceau envoyé et ordinateurs autorisés
  await TrackCover.deleteMany({ user: userId });
  await DesktopNowPlaying.deleteMany({ user: userId });
  await DesktopDevice.deleteMany({ user: userId });

  // 3ter. Suivi des départs de followers : instantané et historique supprimés
  await FollowerTracking.deleteMany({ user: userId });

  // 3quater. Statistiques de chat : sessions enregistrées supprimées
  await ChatSession.deleteMany({ user: userId });

  // 3quinquies. Notifications : supprimées avec le compte (sans attendre l'expiration automatique de 90 jours)
  await NotificationModel.deleteMany({ userId });

  // 4. Données d'authentification (adapter NextAuth)
  await db.collection("sessions").deleteMany({ userId: objectId });
  await db.collection("accounts").deleteMany({ userId: objectId });
  if (user.email) {
    await db.collection("verification_tokens").deleteMany({ identifier: user.email });
  }

  // 5. Le compte lui-même, en dernier
  await User.findByIdAndDelete(userId);
}

/** Liste les sessions actives d'un utilisateur (adaptateur NextAuth, stratégie "database"). */
export async function listActiveSessions(user: any, currentToken?: string) {
  await ensureDb();
  const client = await clientPromise;
  const db = client.db();

  const sessions = await db
    .collection("sessions")
    .find({ userId: new ObjectId(user._id.toString()), expires: { $gt: new Date() } })
    .sort({ expires: -1 })
    .toArray();

  return sessions.map((s: any) => ({
    id: s._id.toString(),
    isCurrent: !!currentToken && s.sessionToken === currentToken,
    expires: s.expires,
    userAgent: s.userAgent ?? null,
    lastSeenAt: s.lastSeenAt ?? null,
  }));
}

/** Supprime une session précise de l'utilisateur, par son _id (vérifie qu'elle lui appartient). */
export async function revokeSession(user: any, sessionId: string) {
  await ensureDb();
  const client = await clientPromise;
  const db = client.db();

  const result = await db.collection("sessions").deleteOne({
    _id: new ObjectId(sessionId),
    userId: new ObjectId(user._id.toString()),
  });

  return result.deletedCount > 0;
}

/** Résumé léger de ce que Twichify conserve (affiché sur la page « Compte & données »). */
export async function getDataSummary(user: any) {
  await ensureDb();
  const userId = user._id.toString();

  const [tickets, ideas, upvoted, downvoted, historyEntries, oldestEntry, trackingDoc, chatSessions] = await Promise.all([
    SupportTicket.countDocuments({ userId }),
    Idea.countDocuments({ authorId: userId }),
    Idea.countDocuments({ upvotes: userId }),
    Idea.countDocuments({ downvotes: userId }),
    TrackHistory.countDocuments({ user: userId }),
    TrackHistory.findOne({ user: userId }, "playedAt").sort({ playedAt: 1 }).lean(),
    FollowerTracking.exists({ user: userId }),
    ChatSession.countDocuments({ user: userId }),
  ]);

  const stats = user.listeningStats || {};

  // Widget bandeau : « actif » = au moins un message à afficher. Le champ est exclu des lectures par défaut du modèle (logos volumineux).
  const bannerDoc: any = await User.findById(userId).select("+bannerWidgetSettings").lean();
  const bannerMessages = sanitizeInfoBanner(bannerDoc?.bannerWidgetSettings).messages.length;

  return {
    name: user.name ?? null,
    email: user.email ?? null,
    image: user.image ?? null,
    role: user.role || "user",
    acceptedTermsAt: user.acceptedTermsAt ?? null,
    spotifyConnected: !!user.spotifyRefreshToken,
    tickets,
    ideas,
    upvoted,
    downvoted,
    bannerMessages,
    // Ce que l'export contient aussi : historique d'écoute détaillé (180 jours), suivi des départs et statistiques de chat.
    listeningHistory: {
      entries: historyEntries,
      oldestAt: (oldestEntry as any)?.playedAt ?? null,
    },
    followerTracking: !!trackingDoc,
    chatStats: {
      enabled: !!user.chatStats?.enabled,
      sessions: chatSessions,
    },
    listening: {
      totalMs: stats.totalMsListened || 0,
      totalTracks: stats.totalTracksPlayed || 0,
      lastTrack: stats.lastTrack?.title
        ? { title: stats.lastTrack.title as string, artist: (stats.lastTrack.artist || "") as string }
        : null,
    },
  };
}
