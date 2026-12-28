"use client";

import { useCallback, useEffect, useState } from "react";
import { CirclePause, CirclePlay, Laptop, RefreshCw, ShieldCheck } from "lucide-react";
import { useToast, ToastDisplay } from "@/components/dashboard/useToast";
import { useDialog } from "@/components/DialogProvider";

interface DeviceRow {
  id: string;
  name: string;
  appVersion: string | null;
  createdAt: string;
  lastSeenAt: string | null;
}

interface DesktopNowPlaying {
  title: string;
  artist: string;
  isPlaying: boolean;
  updatedAt: string;
}

function formatLastSeen(iso: string | null) {
  if (!iso) return "Aucune activité enregistrée";
  const elapsed = Math.max(0, Date.now() - new Date(iso).getTime());
  const diffMin = Math.floor(elapsed / 60000);
  if (diffMin < 1) return "Contacté il y a moins d'une minute";
  if (diffMin < 60) return `Contacté il y a ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Contacté il y a ${diffH} h`;
  return `Contacté il y a ${Math.floor(diffH / 24)} j`;
}

/** Ordinateurs autorisés à utiliser Twichify Desktop avec ce compte, révocables à tout moment. */
export default function DesktopDevices() {
  const { toast, showToast } = useToast();
  const { confirm } = useDialog();

  const [devices, setDevices] = useState<DeviceRow[] | null>(null);
  const [nowPlaying, setNowPlaying] = useState<DesktopNowPlaying | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadDevices = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    try {
      const res = await fetch("/api/user/desktop-devices", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data.devices)) throw new Error("Réponse invalide");
      setDevices(data.devices);
      setNowPlaying(data.nowPlaying ?? null);
      setError(null);
    } catch (loadError) {
      console.error("Erreur chargement appareils Desktop:", loadError);
      setError("Impossible de charger l'état de Twichify Desktop. Réessaie dans un instant.");
    } finally {
      if (!background) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDevices();
    const interval = setInterval(() => void loadDevices(true), 10000);
    return () => clearInterval(interval);
  }, [loadDevices]);

  const revoke = async (device: DeviceRow) => {
    const ok = await confirm({
      title: "Révoquer cet ordinateur ?",
      description: `« ${device.name} » sera déconnecté de Twichify Desktop et devra être autorisé à nouveau pour s'en servir.`,
      confirmLabel: "Révoquer",
    });
    if (!ok) return;

    setRevokingId(device.id);
    try {
      const res = await fetch(`/api/user/desktop-devices/${device.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setDevices((prev) => (prev ? prev.filter((d) => d.id !== device.id) : prev));
      showToast("Ordinateur révoqué.");
      void loadDevices(true);
    } catch (revokeError) {
      console.error("Erreur révocation ordinateur:", revokeError);
      showToast("L'opération a échoué.", "error");
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <section aria-labelledby="desktop-status-title" className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
              nowPlaying?.isPlaying
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                : "border-violet-500/25 bg-violet-500/10 text-violet-300"
            }`}>
              {nowPlaying?.isPlaying ? <CirclePlay size={19} /> : <CirclePause size={19} />}
            </div>
            <div className="min-w-0">
              <h2 id="desktop-status-title" className="text-base font-semibold text-white">État de la musique Desktop</h2>
              {nowPlaying ? (
                <>
                  <p className="mt-1 text-sm font-medium text-zinc-200">
                    {nowPlaying.isPlaying ? "En lecture" : "Desktop connecté · en pause"}
                  </p>
                  <p className="mt-1 truncate text-sm text-zinc-400">
                    {nowPlaying.title}{nowPlaying.artist ? ` · ${nowPlaying.artist}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Dernier signal reçu : {new Date(nowPlaying.updatedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                  Aucune musique reçue récemment. Ouvre Desktop et vérifie qu&apos;une source audio est autorisée dans ses réglages.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadDevices()}
            disabled={loading}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm font-medium text-zinc-300 transition-colors hover:border-violet-500/40 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 disabled:cursor-wait disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Actualiser
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-rose-500/20 bg-rose-500/[0.06] px-3 py-2 text-sm text-rose-200">
            {error}
          </p>
        )}
      </section>

      <section aria-labelledby="desktop-devices-title" className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-purple-500/25 bg-purple-500/10 text-purple-300">
              <Laptop size={18} />
            </div>
            <div>
              <h2 id="desktop-devices-title" className="text-base font-semibold text-white">Ordinateurs autorisés</h2>
              <p className="text-sm text-zinc-400">
                {devices ? `${devices.length} / 10 ordinateurs reliés à ton compte.` : "Ordinateurs reliés à ton compte."}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-xs text-zinc-400">
            <ShieldCheck size={13} /> Révocation à tout moment
          </span>
        </div>

        {loading && devices === null ? (
          <div className="h-16 animate-pulse rounded-xl bg-white/[0.04]" />
        ) : devices === null && error ? (
          <p className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-sm text-zinc-400">
            Actualise la page après le rétablissement de la connexion pour afficher tes ordinateurs.
          </p>
        ) : devices && devices.length > 0 ? (
          <ul className="space-y-2">
            {devices.map((device) => (
              <li key={device.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5 text-sm">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Laptop size={15} className="shrink-0 text-zinc-500" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-zinc-200">
                      {device.name}
                      {device.appVersion && <span className="ml-1.5 font-normal text-zinc-500">v{device.appVersion}</span>}
                    </p>
                    <p className="truncate text-xs text-zinc-400">
                      {formatLastSeen(device.lastSeenAt)} · autorisé le{" "}
                      {new Date(device.createdAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" })}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void revoke(device)}
                  disabled={revokingId === device.id}
                  className="shrink-0 cursor-pointer rounded px-2 py-1 text-sm font-medium text-zinc-400 transition-colors hover:text-rose-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 disabled:opacity-50"
                >
                  {revokingId === device.id ? "..." : "Révoquer"}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-sm leading-relaxed text-zinc-400">
            Aucun ordinateur autorisé. Ouvre Twichify Desktop, clique sur « Se connecter », puis valide l&apos;ordinateur avec ton compte.
          </p>
        )}
      </section>

      <ToastDisplay toast={toast} />
    </div>
  );
}
