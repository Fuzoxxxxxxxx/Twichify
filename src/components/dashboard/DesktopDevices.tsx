"use client";

import { useEffect, useState } from "react";
import { Laptop } from "lucide-react";
import { useToast, ToastDisplay } from "@/components/dashboard/useToast";
import { useDialog } from "@/components/DialogProvider";

interface DeviceRow {
  id: string;
  name: string;
  appVersion: string | null;
  createdAt: string;
  lastSeenAt: string | null;
}

function formatLastSeen(iso: string | null) {
  if (!iso) return "Jamais utilisé depuis l'autorisation";
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (diffMin < 5) return "Actif à l'instant";
  if (diffMin < 60) return `Actif il y a ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Actif il y a ${diffH} h`;
  return `Actif il y a ${Math.floor(diffH / 24)} j`;
}

/** Ordinateurs autorisés à utiliser Twichify Desktop avec ce compte, révocables à tout moment. */
export default function DesktopDevices() {
  const { toast, showToast } = useToast();
  const { confirm } = useDialog();

  const [devices, setDevices] = useState<DeviceRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/user/desktop-devices")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setDevices(data.devices))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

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
    } catch (error) {
      console.error("Erreur révocation ordinateur:", error);
      showToast("L'opération a échoué.", "error");
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-purple-500/25 bg-purple-500/10 text-purple-300">
          <Laptop size={18} />
        </div>
        <div>
          <h3 className="text-base font-semibold text-white">Ordinateurs Twichify Desktop</h3>
          <p className="text-sm text-zinc-400">Les ordinateurs autorisés à utiliser l'application Windows avec ton compte.</p>
        </div>
      </div>

      {loading ? (
        <div className="h-12 animate-pulse rounded-xl bg-white/[0.04]" />
      ) : devices && devices.length > 0 ? (
        <ul className="space-y-2">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5 text-sm">
              <div className="flex min-w-0 items-center gap-2.5">
                <Laptop size={15} className="text-zinc-500" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-zinc-200">
                    {d.name}
                    {d.appVersion && <span className="ml-1.5 font-normal text-zinc-500">v{d.appVersion}</span>}
                  </p>
                  <p className="truncate text-xs text-zinc-400">
                    {formatLastSeen(d.lastSeenAt)} · autorisé le{" "}
                    {new Date(d.createdAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" })}
                  </p>
                </div>
              </div>
              <button
                onClick={() => revoke(d)}
                disabled={revokingId === d.id}
                className="shrink-0 cursor-pointer rounded px-2 py-1 text-sm font-medium text-zinc-400 transition-colors hover:text-rose-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 disabled:opacity-50"
              >
                {revokingId === d.id ? "..." : "Révoquer"}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-zinc-400">Aucun ordinateur autorisé. Ouvre l'application Twichify Desktop et clique sur « Se connecter » pour en ajouter un.</p>
      )}

      <ToastDisplay toast={toast} />
    </div>
  );
}
