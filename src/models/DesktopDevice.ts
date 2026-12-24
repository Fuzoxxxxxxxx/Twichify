import { Schema, model, models, Types } from "mongoose";

// Un document = un ordinateur autorisé à utiliser Twichify Desktop avec le compte de l'utilisateur.
// Le jeton n'est jamais stocké en clair : seule son empreinte SHA-256 l'est (comme un mot de passe).
// L'utilisateur peut révoquer un ordinateur depuis le dashboard : le document est supprimé, le jeton cesse de fonctionner.
const DesktopDeviceSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, maxlength: 60 },
    tokenHash: { type: String, required: true },
    appVersion: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: null },
  },
  { timestamps: false }
);

DesktopDeviceSchema.index({ tokenHash: 1 }, { unique: true });
DesktopDeviceSchema.index({ user: 1, createdAt: -1 });

const DesktopDevice = models.DesktopDevice || model("DesktopDevice", DesktopDeviceSchema);
export default DesktopDevice;

export type DesktopDeviceDoc = {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  name: string;
  tokenHash: string;
  appVersion: string;
  createdAt: Date;
  lastSeenAt: Date | null;
};
