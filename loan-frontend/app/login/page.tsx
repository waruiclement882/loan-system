"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL || "https://loan-system-h794.onrender.com";

const FEATURES = [
  "Secure login with an authenticator app",
  "Real-time loan portfolio tracking",
  "KCB Paybill integration",
  "Multi-branch management",
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [method, setMethod] = useState<"email" | "sms">("email");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch(API + "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, method }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
      } else if (data.requires_totp || data.requires_otp) {
        if (data.challenge) sessionStorage.setItem("otp_challenge", data.challenge);
        else sessionStorage.removeItem("otp_challenge");
        router.push("/otp?user_id=" + data.user_id + "&method=" + data.method + "&message=" + encodeURIComponent(data.message));
      } else {
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        router.push("/dashboard");
      }
    } catch {
      setError("Connection failed. Please try again.");
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] flex">
      <div className="hidden lg:flex lg:w-1/2 bg-[#04342C] flex-col items-center justify-center p-12">
        <div className="text-center">
          <div className="w-20 h-20 bg-[#1D9E75] rounded-2xl flex items-center justify-center mx-auto mb-6">
            <span className="text-3xl font-black text-white">LL</span>
          </div>
          <h1 className="text-4xl font-bold text-white mb-3">Lunar Lumina Solutions</h1>
          <p className="text-[#A7F3D0] text-lg mb-10">Microfinance Management System</p>
          <ul className="text-left space-y-4">
            {FEATURES.map((f) => (
              <li key={f} className="flex items-center gap-3 text-white/90 text-sm">
                <span className="w-6 h-6 rounded-full bg-[#1D9E75] flex items-center justify-center flex-shrink-0">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
                </span>
                {f}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="lg:hidden text-center mb-6">
            <div className="w-14 h-14 bg-[#04342C] rounded-2xl flex items-center justify-center mx-auto mb-3">
              <span className="text-xl font-black text-white">LL</span>
            </div>
            <h1 className="text-xl font-bold text-[#04342C]">Lunar Lumina Solutions</h1>
          </div>

          <div className="bg-white rounded-2xl shadow-lg p-8">
            <h2 className="text-2xl font-bold text-[#04342C]">Sign In</h2>
            <p className="text-gray-500 text-sm mt-1 mb-6">Enter your credentials to continue</p>

            <form onSubmit={handleLogin}>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#1D9E75] focus:ring-2 focus:ring-[#1D9E75]/20 transition-all mb-5"
              />

              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-semibold text-gray-700">Password</label>
                <button type="button" onClick={() => router.push("/forgot-password")} className="text-[#1D9E75] text-xs hover:underline">
                  Forgot password?
                </button>
              </div>
              <div className="relative mb-5">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  required
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#1D9E75] focus:ring-2 focus:ring-[#1D9E75]/20 transition-all pr-16"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>

              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">First login only: send my code by</p>
              <div className="grid grid-cols-2 gap-3 mb-2">
                {(["email", "sms"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={
                      "p-3 rounded-xl border-2 transition-all text-sm font-medium " +
                      (method === m ? "border-[#04342C] bg-[#F0FDF4] text-[#04342C]" : "border-gray-200 text-gray-500 hover:border-gray-300")
                    }
                  >
                    {m === "email" ? "Email" : "SMS"}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-500 mb-5">
                Already set up the authenticator app? Just sign in. We will ask for the code from your app.
              </p>

              {error && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#04342C] text-white py-3 rounded-xl font-semibold text-base hover:bg-[#0F6E56] transition-colors disabled:opacity-60"
              >
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>

            <p className="text-center text-xs text-gray-400 mt-6">Protected by 2-factor authentication</p>
          </div>
        </div>
      </div>
    </div>
  );
}
