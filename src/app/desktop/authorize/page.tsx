"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, useSession } from "next-auth/react";
import { CheckCircle2, Laptop, ShieldCheck, XCircle } from "lucide-react";

type RequestInfo = { deviceName: string; appVersion: string; userCode: string; status: "pending" | "approved" | "denied" };
type Phase = "loading" | "needs-login" | "ready" | "approved" | "denied" | "error";

function AuthorizeContent() {
  const params = useSearchParams();
  const requestId = params.get("request") ?? "";
  const { data: session, status } = useSession();

  const [phase, setPhase] = useState<Phase>("loading");
  const [info, setInfo] = useState<RequestInfo | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!/^[a-f0-9]{32}$/.test(requestId)) {
      setMessage("Ce lien d'autorisation n'est pas valide. Relance la connexion depuis l'application Twichify Desktop.");
      setPhase("error");
      return;
    }
    if (status === "loading") return;
    if (status === "unauthenticated") {
      setPhase("needs-login");
      return;
    }

    let cancelled = false;
    fetch(`/api/desktop/auth/request?id=${requestId}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setMessage(data.error || "Demande introuvable ou expirée. Relance la connexion depuis l'application.");
          setPhase("error");
          return;
        }
        setInfo(data);
        setPhase(data.status === "approved" ? "approved" : data.status === "denied" ? "denied" : "ready");
      })
      .catch(() => {
        if (cancelled) return;
        setMessage("Impossible de contacter Twichify. Réessaie dans un instant.");
        setPhase("error");
      });

    return () => {
      cancelled = true;
    };
  }, [requestId, status]);

  const decide = async (decision: "approve" | "deny") => {
    setBusy(true);
    try {
      const res = await fetch("/api/desktop/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.error || "L'opération a échoué. Réessaie.");
        setPhase("error");
        return;
      }
      setPhase(decision === "approve" ? "approved" : "denied");
    } catch {
      setMessage("Impossible de contacter Twichify. Réessaie dans un instant.");
      setPhase("error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-[calc(100vh-2rem)] items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-8 shadow-2xl shadow-black/40">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-purple-500/25 bg-purple-500/10 text-purple-300">
            <Laptop size={20} />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-300">Twichify Desktop</p>
            <h1 className="font-display text-xl font-bold tracking-tight text-white">Autoriser cet ordinateur</h1>
          </div>
        </div>

        {phase === "loading" && <div className="twichify-skeleton h-40 rounded-xl border border-white/5" aria-busy="true" />}

        {phase === "needs-login" && (
          <div className="space-y-5">
            <p className="text-sm leading-relaxed text-zinc-400">
              Connecte-toi avec ton compte Twitch pour relier l'application Twichify Desktop à ton compte Twichify.
            </p>
            <button
              onClick={() => signIn("twitch", { callbackUrl: window.location.href })}
              className="w-full cursor-pointer rounded-xl bg-purple-600 px-6 py-3.5 text-base font-semibold text-white transition-colors hover:bg-purple-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400"
            >
              Se connecter avec Twitch
            </button>
          </div>
        )}

        {phase === "ready" && info && (
          <div className="space-y-5">
            <p className="text-sm leading-relaxed text-zinc-400">
              Un ordinateur demande l'accès à ton compte{session?.user?.name ? <> <span className="font-semibold text-zinc-200">{session.user.name}</span></> : null}.
              Tu pourras le révoquer à tout moment depuis ton compte.
            </p>

            <div className="space-y-3 rounded-xl border border-white/10 bg-black/30 p-4">
              <div>
                <p className="text-xs text-zinc-500">Ordinateur</p>
                <p className="text-sm font-semibold text-white">{info.deviceName}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">Code affiché dans l'application</p>
                <p className="font-mono text-2xl font-black tracking-[0.25em] text-purple-200">{info.userCode}</p>
              </div>
            </div>

            <p className="flex items-start gap-2 text-xs leading-relaxed text-zinc-400">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-400" />
              N'autorise que si ce code est identique à celui affiché dans ton application Twichify Desktop.
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => decide("deny")}
                disabled={busy}
                className="flex-1 cursor-pointer rounded-xl border border-white/15 py-3 text-sm font-semibold text-zinc-200 transition-colors hover:border-white/30 hover:text-white disabled:opacity-50"
              >
                Refuser
              </button>
              <button
                onClick={() => decide("approve")}
                disabled={busy}
                className="flex-1 cursor-pointer rounded-xl bg-purple-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-purple-500 disabled:opacity-60"
              >
                {busy ? "..." : "Autoriser"}
              </button>
            </div>
          </div>
        )}

        {phase === "approved" && (
          <div className="space-y-3 text-center">
            <CheckCircle2 size={40} className="mx-auto text-emerald-400" />
            <h2 className="text-lg font-bold text-white">Ordinateur autorisé</h2>
            <p className="text-sm leading-relaxed text-zinc-400">Tu peux retourner dans l'application Twichify Desktop : la connexion se termine toute seule. Cette page peut être fermée.</p>
          </div>
        )}

        {phase === "denied" && (
          <div className="space-y-3 text-center">
            <XCircle size={40} className="mx-auto text-zinc-500" />
            <h2 className="text-lg font-bold text-white">Demande refusée</h2>
            <p className="text-sm leading-relaxed text-zinc-400">L'ordinateur n'a pas été autorisé. Tu peux fermer cette page.</p>
          </div>
        )}

        {phase === "error" && (
          <div className="space-y-3 text-center">
            <XCircle size={40} className="mx-auto text-rose-400" />
            <h2 className="text-lg font-bold text-white">Autorisation impossible</h2>
            <p className="text-sm leading-relaxed text-zinc-400">{message}</p>
          </div>
        )}
      </div>
    </main>
  );
}

export default function DesktopAuthorizePage() {
  return (
    <Suspense fallback={null}>
      <AuthorizeContent />
    </Suspense>
  );
}
