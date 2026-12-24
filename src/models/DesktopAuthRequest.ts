import { Schema, model, models } from "mongoose";

// Demande de connexion d'une application Desktop (flux « code d'appareil »), valable 10 minutes.
//  1. Desktop crée la demande (start) et reçoit un `pollSecret` qu'il est seul à connaître ;
//  2. l'utilisateur ouvre /desktop/authorize?request=<requestId>, se connecte via Twitch et approuve ;
//  3. Desktop interroge (poll) avec son `pollSecret` et récupère le jeton une seule fois : la demande est alors supprimée.
// Le jeton en clair n'existe ici que entre l'approbation et la récupération (quelques secondes), puis le document est supprimé
// (ou expire automatiquement : index TTL sur expiresAt).
const DesktopAuthRequestSchema = new Schema({
  requestId: { type: String, required: true },
  pollSecretHash: { type: String, required: true },
  userCode: { type: String, required: true },
  deviceName: { type: String, required: true },
  appVersion: { type: String, default: "" },
  ipHash: { type: String, default: "" },
  status: { type: String, enum: ["pending", "approved", "denied"], default: "pending" },
  user: { type: Schema.Types.ObjectId, ref: "User", default: null },
  deviceToken: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
});

DesktopAuthRequestSchema.index({ requestId: 1 }, { unique: true });
DesktopAuthRequestSchema.index({ ipHash: 1, createdAt: -1 });
DesktopAuthRequestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const DesktopAuthRequest = models.DesktopAuthRequest || model("DesktopAuthRequest", DesktopAuthRequestSchema);
export default DesktopAuthRequest;
