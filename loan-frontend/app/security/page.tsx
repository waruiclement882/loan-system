"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL || "https://loan-system-h794.onrender.com";

type Status = { enabled: boolean; enrolled_at: string | null; recovery_left: number };
type SetupInfo = { secret: string; secret_grouped: string; account: string; issuer: string };

const normalise = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
const CHECK_INDEX = 3;

export default function SecurityPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [setup, setSetup] = useState<SetupInfo | null>(null);
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [typed, setTyped] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  const getHeaders = (): Record<string, string> => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : "";
    return { "Content-Type": "application/json", Authorization: "Bearer " + token };
  };

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/login"); return; }
    loadStatus();
  }, []);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch(API + "/api/auth/totp/status", { headers: getHeaders() });
      if (res.status === 401) { router.push("/login"); return; }
      const data = await res.json();
      if (data.error) setError(data.error);
      else setStatus(data as Status);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    }
    setLoading(false);
  };

  const startSetup = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(API + "/api/auth/totp/setup", { method: "POST", headers: getHeaders() });
      const data = await res.json();
      if (data.error) setError(data.error);
      else setSetup(data as SetupInfo);
    } catch {
      setError("Could not start setup. Please try again.");
    }
    setBusy(false);
  };

  const confirmCode = async () => {
    const clean = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(clean)) { setError("Enter the 6-digit code shown in the app."); return; }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(API + "/api/auth/totp/confirm", { method: "POST", headers: getHeaders(), body: JSON.stringify({ code: clean }) });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
      } else {
        setRecovery(data.recovery_codes as string[]);
        setSetup(null);
        setCode("");
      }
    } catch {
      setError("Could not verify the code. Please try again.");
    }
    setBusy(false);
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      setError("Copy is not available here. Press and hold the text to copy it.");
    }
  };

  const typedOk = recovery !== null && normalise(typed) === normalise(recovery[CHECK_INDEX] || "");

  return (
    <div className="min-h-screen bg-[#F0F2F5] px-4 py-6">
      <div className="max-w-md mx-auto">
        <div className="bg-[#0B2545] rounded-2xl p-5 mb-4 text-white">
          <p className="text-xs text-white/60 uppercase tracking-wide">Account security</p>
          <h1 className="text-xl font-bold mt-1">Authenticator app</h1>
          <p className="text-sm text-white/70 mt-1">Protect your Lunar Lumina login with a code from your phone.</p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
        )}

        {loading && (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-4 border-[#1565C0] border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {!loading && recovery !== null && (
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <h2 className="font-bold text-[#0B2545]">Save your recovery codes</h2>
            <p className="text-sm text-gray-600 mt-1">
              If you lose your phone, each code below lets you log in once. They are shown only now. Write them on paper and keep them somewhere safe.
            </p>
            <div className="grid grid-cols-2 gap-2 mt-4">
              {recovery.map((c, i) => (
                <div key={c} className="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-center font-mono text-sm text-gray-800">
                  <span className="text-gray-400 mr-1">{i + 1}.</span>{c}
                </div>
              ))}
            </div>
            <button
              onClick={() => copyText(recovery.join("\n"), "codes")}
              className="mt-3 w-full rounded-xl border border-gray-200 bg-white py-2.5 text-sm font-semibold text-gray-700"
            >
              {copied === "codes" ? "Copied" : "Copy all codes"}
            </button>
            <label className="block mt-5 text-xs font-semibold text-gray-500 uppercase tracking-wide">
              Type recovery code number {CHECK_INDEX + 1} to confirm you saved them
            </label>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              placeholder="XXXXX-XXXXX"
              className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-3 text-center font-mono text-base focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30"
            />
            <button
              onClick={() => router.push("/dashboard")}
              disabled={!typedOk}
              className="mt-4 w-full rounded-xl bg-[#1565C0] py-3 text-sm font-semibold text-white disabled:opacity-40"
            >
              Continue
            </button>
          </div>
        )}

        {!loading && recovery === null && status !== null && status.enabled && (
          <div className="bg-white rounded-2xl border border-green-200 p-5">
            <h2 className="font-bold text-green-800">Authenticator is on</h2>
            <p className="text-sm text-gray-600 mt-1">
              Set up on {status.enrolled_at ? new Date(status.enrolled_at).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "an earlier date"}.
              You have {status.recovery_left} recovery code{status.recovery_left === 1 ? "" : "s"} left.
            </p>
            <p className="text-sm text-gray-500 mt-3">
              Lost your phone? Use one of your recovery codes when you log in, or ask your administrator to reset your authenticator.
            </p>
            <button onClick={() => router.push("/dashboard")} className="mt-4 w-full rounded-xl bg-[#1565C0] py-3 text-sm font-semibold text-white">
              Back to dashboard
            </button>
          </div>
        )}

        {!loading && recovery === null && status !== null && !status.enabled && setup === null && (
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <h2 className="font-bold text-[#0B2545]">Step 1: install the app</h2>
            <p className="text-sm text-gray-600 mt-1">Install Microsoft Authenticator on this phone. It is free.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href="https://play.google.com/store/apps/details?id=com.azure.authenticator" target="_blank" rel="noopener noreferrer"
                className="rounded-xl border border-gray-200 py-2.5 text-center text-sm font-semibold text-[#1565C0]">Android</a>
              <a href="https://apps.apple.com/app/microsoft-authenticator/id983156458" target="_blank" rel="noopener noreferrer"
                className="rounded-xl border border-gray-200 py-2.5 text-center text-sm font-semibold text-[#1565C0]">iPhone</a>
            </div>
            <h2 className="font-bold text-[#0B2545] mt-6">Step 2: get your setup key</h2>
            <p className="text-sm text-gray-600 mt-1">The key appears only on your own screen. Do not share it or take a screenshot.</p>
            <button onClick={startSetup} disabled={busy}
              className="mt-3 w-full rounded-xl bg-[#1565C0] py-3 text-sm font-semibold text-white disabled:opacity-50">
              {busy ? "Please wait..." : "Get my setup key"}
            </button>
          </div>
        )}

        {!loading && recovery === null && setup !== null && (
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <h2 className="font-bold text-[#0B2545]">Your setup key</h2>
            <input
              readOnly
              value={setup.secret_grouped}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-2 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-center font-mono text-base tracking-wide"
            />
            <button onClick={() => copyText(setup.secret, "key")}
              className="mt-2 w-full rounded-xl border border-gray-200 bg-white py-2.5 text-sm font-semibold text-gray-700">
              {copied === "key" ? "Copied" : "Copy key"}
            </button>
            <ol className="mt-4 space-y-1.5 text-sm text-gray-700 list-decimal list-inside">
              <li>Open Microsoft Authenticator.</li>
              <li>Tap the + button to add an account.</li>
              <li>Choose Other account (Google, Facebook, etc.).</li>
              <li>Choose Enter code manually.</li>
              <li>Name it {setup.issuer}, paste the key, then tap Finish.</li>
              <li>Come back here and type the 6-digit code the app shows.</li>
            </ol>
            <label className="block mt-5 text-xs font-semibold text-gray-500 uppercase tracking-wide">6-digit code from the app</label>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              placeholder="123456"
              className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-3 text-center font-mono text-xl tracking-widest focus:outline-none focus:ring-2 focus:ring-[#1565C0]/30"
            />
            <button onClick={confirmCode} disabled={busy}
              className="mt-3 w-full rounded-xl bg-[#059669] py-3 text-sm font-semibold text-white disabled:opacity-50">
              {busy ? "Checking..." : "Confirm and turn on"}
            </button>
            <p className="mt-3 text-xs text-gray-400">Anyone who has this key can create your login codes. Keep it private.</p>
          </div>
        )}
      </div>
    </div>
  );
}
