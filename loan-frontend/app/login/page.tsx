"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL || "https://loan-system-h794.onrender.com";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [method, setMethod] = useState<"email" | "sms">("email");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, method })
      });
      const data = await res.json();

      if (data.error) {
        setError(data.error);
      } else if (data.requires_otp) {
        if (data.challenge) {
          sessionStorage.setItem("otp_challenge", data.challenge);
        } else {
          sessionStorage.removeItem("otp_challenge");
        }
        router.push(`/otp?user_id=${data.user_id}&method=${data.method}&message=${encodeURIComponent(data.message)}`);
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
    <div className="min-h-screen bg-[#F4F7F5] flex flex-col lg:flex-row">
      <div className="w-full lg:w-1/2 p-4 pb-0 lg:p-4 lg:h-screen lg:sticky lg:top-0">
        <div className="relative w-full h-52 sm:h-64 lg:h-full rounded-2xl overflow-hidden bg-[#04342C]">
          {!videoFailed ? (
            <video
              className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              poster="/images/login-poster.jpg"
              aria-hidden="true"
              tabIndex={-1}
            >
              <source src="/videos/login.mp4" type="video/mp4" onError={() => setVideoFailed(true)} />
            </video>
          ) : (
            <img
              src="/images/login-poster.jpg"
              alt="Blessed Ventures"
              className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            />
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-[#04342C]/90 via-[#04342C]/35 to-transparent pointer-events-none" />
          <div className="relative z-10 h-full flex flex-col justify-between p-5 sm:p-8 text-white pointer-events-none">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-[#1D9E75] rounded-xl flex items-center justify-center shadow">
                <span className="text-xl">🏦</span>
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold leading-tight">Blessed Ventures</h1>
                <p className="text-[#A7F3D0] text-xs">Microfinance Management System</p>
              </div>
            </div>

            <div>
              <p className="text-base sm:text-2xl font-semibold leading-snug max-w-md">
                Loans, payments and customers, all in one place.
              </p>
              <p className="hidden sm:block text-[#A7F3D0] text-sm mt-1">
                Secure 2FA staff portal — protected access
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="w-full lg:w-1/2 flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-8">
            <h2 className="text-2xl font-bold text-[#04342C] mb-1">Staff Sign In</h2>
            <p className="text-gray-500 text-sm mb-6">Enter your credentials to continue</p>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#1D9E75] focus:ring-2 focus:ring-[#1D9E75]/20 transition-all"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <label className="block text-sm font-medium text-gray-700">Password</label>
                  <button
                    type="button"
                    onClick={() => router.push("/forgot-password")}
                    className="text-[#1D9E75] text-xs hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#1D9E75] focus:ring-2 focus:ring-[#1D9E75]/20 transition-all pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Send verification code via</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMethod("email")}
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border-2 transition-all text-sm font-medium ${
                      method === "email"
                        ? "border-[#04342C] bg-[#F0FDF4] text-[#04342C]"
                        : "border-gray-200 text-gray-500 hover:border-gray-300"
                    }`}
                  >
                    <span className="text-lg">📧</span> Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethod("sms")}
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border-2 transition-all text-sm font-medium ${
                      method === "sms"
                        ? "border-[#04342C] bg-[#F0FDF4] text-[#04342C]"
                        : "border-gray-200 text-gray-500 hover:border-gray-300"
                    }`}
                  >
                    <span className="text-lg">📱</span> SMS
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3">
                  <p className="text-red-600 text-sm text-center">{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#04342C] text-white py-3 rounded-xl font-semibold hover:bg-[#0F6E56] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? "Signing in..." : "Sign In →"}
              </button>
            </form>

            <p className="text-center text-xs text-gray-400 mt-6">
              🔒 Protected by Two-Factor Authentication
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
