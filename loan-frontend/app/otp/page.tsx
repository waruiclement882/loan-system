"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL || "https://loan-system-h794.onrender.com";
const EMPTY = ["", "", "", "", "", ""];

function OTPContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const userId = searchParams.get("user_id");
  const method = searchParams.get("method");
  const message = searchParams.get("message");
  const isTotp = method === "totp";

  const [code, setCode] = useState<string[]>(EMPTY);
  const [recovery, setRecovery] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [timeLeft, setTimeLeft] = useState(180);
  const [resendCooldown, setResendCooldown] = useState(60);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!userId) { router.push("/login"); return; }
    if (isTotp) return;
    const timer = setInterval(() => {
      setTimeLeft((t) => { if (t <= 1) { clearInterval(timer); return 0; } return t - 1; });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isTotp || resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  const formatTime = (s: number) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

  const handleInput = (i: number, val: string) => {
    if (!/^\d*$/.test(val)) return;
    const next = [...code];
    next[i] = val.slice(-1);
    setCode(next);
    setError("");
    if (val && i < 5) inputRefs.current[i + 1]?.focus();
    if (val && i === 5 && next.every((d) => d)) handleVerify(next.join(""));
  };

  const handleKeyDown = (i: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !code[i] && i > 0) inputRefs.current[i - 1]?.focus();
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (pasted.length === 6) { setCode(pasted.split("")); handleVerify(pasted); }
  };

  const handleVerify = async (fullCode?: string) => {
    const challenge = sessionStorage.getItem("otp_challenge") || undefined;
    let url = API + "/api/auth/verify-otp";
    let body: Record<string, unknown>;

    if (isTotp) {
      url = API + "/api/auth/totp/verify";
      if (useRecovery) {
        if (!recovery.trim()) { setError("Enter one of your recovery codes."); return; }
        body = { challenge, recovery_code: recovery.trim() };
      } else {
        const otp = fullCode || code.join("");
        if (otp.length < 6) { setError("Please enter all 6 digits"); return; }
        body = { challenge, code: otp };
      }
    } else {
      const otp = fullCode || code.join("");
      if (otp.length < 6) { setError("Please enter all 6 digits"); return; }
      if (timeLeft === 0) { setError("Code expired. Please request a new one."); return; }
      body = { user_id: userId, code: otp, challenge };
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        setCode(EMPTY);
        inputRefs.current[0]?.focus();
      } else {
        sessionStorage.removeItem("otp_challenge");
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        router.push("/dashboard");
      }
    } catch {
      setError("Verification failed. Please try again.");
    }
    setLoading(false);
  };

  const handleResend = async () => {
    setResending(true);
    try {
      const res = await fetch(API + "/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, method, challenge: sessionStorage.getItem("otp_challenge") || undefined }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
      } else {
        setCode(EMPTY);
        setTimeLeft(180);
        setResendCooldown(60);
        setError("");
        inputRefs.current[0]?.focus();
      }
    } catch {
      setError("Failed to resend. Try again.");
    }
    setResending(false);
  };

  const switchMode = () => {
    setUseRecovery(!useRecovery);
    setError("");
    setCode(EMPTY);
    setRecovery("");
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-8">
        <div className="text-center mb-6">
          <div className="w-14 h-14 bg-[#04342C] rounded-2xl flex items-center justify-center mx-auto mb-4">
            <span className="text-xl font-black text-white">LL</span>
          </div>
          <h1 className="text-2xl font-bold text-[#04342C]">{isTotp ? "Authenticator code" : "Enter Your Code"}</h1>
          <p className="text-gray-500 text-sm mt-1">
            {isTotp
              ? (useRecovery ? "Enter one of your saved recovery codes." : "Open Microsoft Authenticator and enter the 6-digit code for Lunar Lumina.")
              : (method === "sms" ? "We sent a 6-digit code via SMS" : "We sent a 6-digit code to your email")}
          </p>
          {!isTotp && message && <p className="text-xs text-gray-400 mt-1">{message}</p>}
        </div>

        {!isTotp && (
          <div className={"text-center mb-6 text-sm " + (timeLeft <= 30 ? "text-red-500" : "text-gray-500")}>
            {timeLeft > 0 ? "Code expires in " + formatTime(timeLeft) : "Code expired - request a new one"}
          </div>
        )}

        {isTotp && useRecovery ? (
          <input
            value={recovery}
            onChange={(e) => { setRecovery(e.target.value); setError(""); }}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="XXXXX-XXXXX"
            className="w-full mb-4 rounded-xl border-2 border-gray-200 px-3 py-3 text-center font-mono text-lg outline-none focus:border-[#1D9E75]"
          />
        ) : (
          <div className="flex justify-center gap-2 mb-4" onPaste={handlePaste}>
            {code.map((digit, i) => (
              <input
                key={i}
                ref={(el) => { inputRefs.current[i] = el; }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleInput(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                className={
                  "w-12 h-14 text-center text-2xl font-bold border-2 rounded-xl outline-none transition-all " +
                  (digit ? "border-[#04342C] bg-[#F0FDF4]" : "border-gray-200") + " " +
                  (error ? "border-red-400" : "") + " focus:border-[#1D9E75] focus:ring-2 focus:ring-[#1D9E75]/20"
                }
              />
            ))}
          </div>
        )}

        {error && <p className="text-red-500 text-sm text-center mb-4">{error}</p>}

        <button
          onClick={() => handleVerify()}
          disabled={loading || (isTotp && useRecovery ? !recovery.trim() : code.some((d) => !d)) || (!isTotp && timeLeft === 0)}
          className="w-full bg-[#04342C] text-white py-3 rounded-xl font-semibold text-base hover:bg-[#0F6E56] transition-colors disabled:opacity-50 disabled:cursor-not-allowed mb-4"
        >
          {loading ? "Verifying..." : "Verify Code"}
        </button>

        {isTotp ? (
          <div className="text-center space-y-2">
            <button onClick={switchMode} className="text-[#1D9E75] font-semibold text-sm hover:underline">
              {useRecovery ? "Use an authenticator code instead" : "Use a recovery code instead"}
            </button>
            <p className="text-xs text-gray-400">Lost your phone? Use a recovery code, or ask your administrator to reset your authenticator.</p>
          </div>
        ) : (
          <div className="text-center">
            <p className="text-gray-500 text-sm mb-1">Did not receive the code?</p>
            <button
              onClick={handleResend}
              disabled={resending || resendCooldown > 0}
              className="text-[#1D9E75] font-semibold text-sm hover:underline disabled:opacity-50 disabled:no-underline"
            >
              {resending ? "Sending..." : resendCooldown > 0 ? "Resend in " + resendCooldown + "s" : "Resend Code"}
            </button>
          </div>
        )}

        <div className="text-center mt-4">
          <button onClick={() => router.push("/login")} className="text-gray-400 text-xs hover:text-gray-600">Back to Login</button>
        </div>
      </div>
    </div>
  );
}

export default function OTPPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-gray-400 text-sm">Loading...</div>}>
      <OTPContent />
    </Suspense>
  );
}
