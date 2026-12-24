import crypto from "crypto";
import mongoose from "mongoose";
import User from "@/models/User";
import DesktopDevice from "@/models/DesktopDevice";

/**
 * Autorisation des ordinateurs (application Twichify Desktop).
 *
 * Pas de second système de comptes : un ordinateur est rattaché à un utilisateur Twichify existant (connecté via Twitch)
 * qui l'approuve depuis le site. Desktop reçoit alors un jeton d'appareil (`tfd_` + 64 hexadécimaux), envoyé ensuite
 * en `Authorization: Bearer`. Seule son empreinte SHA-256 est stockée ; la révocation depuis le dashboard le rend inutilisable.
 */

export const DESKTOP_TOKEN_PATTERN = /^tfd_[a-f0-9]{64}$/;
export const REQUEST_ID_PATTERN = /^[a-f0-9]{32}$/;
export const POLL_SECRET_PATTERN = /^[a-f0-9]{64}$/;
export const MAX_DEVICES_PER_USER = 10;
export const REQUEST_TTL_MS = 10 * 60 * 1000;
export const MAX_REQUESTS_PER_IP = 10; // demandes créées par adresse IP sur la durée de vie d'une demande

const LAST_SEEN_INTERVAL_MS = 5 * 60 * 1000;
const USER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O/1/I pour éviter les confusions

export const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function connectDb() {
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(process.env.DATABASE_URL!);
  }
}

export const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

export const generateRequestId = () => crypto.randomBytes(16).toString("hex");
export const generatePollSecret = () => crypto.randomBytes(32).toString("hex");
export const generateDeviceToken = () => `tfd_${crypto.randomBytes(32).toString("hex")}`;

/** Code lisible XXXX-XXXX, affiché dans l'application ET sur la page d'autorisation pour que l'utilisateur vérifie qu'ils correspondent. */
export function generateUserCode() {
  const chars = Array.from({ length: 8 }, () => USER_CODE_ALPHABET[crypto.randomInt(USER_CODE_ALPHABET.length)]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

/** Empreinte de l'adresse IP (jamais l'IP elle-même) : sert uniquement à limiter le nombre de demandes, et expire avec elles. */
export function clientIpHash(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || req.headers.get("x-real-ip") || "unknown";
  return sha256(`${ip}|${process.env.NEXTAUTH_SECRET ?? ""}`).slice(0, 32);
}

/** Texte saisi par l'application : sans caractères de contrôle, tronqué. */
export function cleanText(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

export function siteOrigin(req: Request) {
  const configured = process.env.NEXTAUTH_URL?.replace(/\/+$/, "");
  return configured || new URL(req.url).origin;
}

/** Les actions faites depuis le navigateur (approuver, révoquer) doivent venir de notre propre site. */
export function isSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true; // pas d'en-tête : requête non issue d'un navigateur inter-sites
  try {
    return new URL(origin).origin === new URL(siteOrigin(req)).origin || new URL(origin).origin === new URL(req.url).origin;
  } catch {
    return false;
  }
}

/** Authentifie une requête de l'application Desktop (Authorization: Bearer tfd_…). Renvoie null si le jeton est absent, invalide ou révoqué. */
export async function authenticateDesktop(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/.exec(header);
  const token = match?.[1];
  if (!token || !DESKTOP_TOKEN_PATTERN.test(token)) return null;

  await connectDb();

  const device = await DesktopDevice.findOne({ tokenHash: sha256(token) });
  if (!device) return null;

  const user = await User.findById(device.user);
  if (!user) {
    await DesktopDevice.deleteOne({ _id: device._id });
    return null;
  }

  // Dernière activité : écriture au plus toutes les 5 minutes (best effort).
  if (!device.lastSeenAt || Date.now() - new Date(device.lastSeenAt).getTime() > LAST_SEEN_INTERVAL_MS) {
    DesktopDevice.updateOne({ _id: device._id }, { $set: { lastSeenAt: new Date() } }).catch(() => {});
  }

  return { user, device };
}
