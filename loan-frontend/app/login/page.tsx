"use client";
import { useEffect, useState } from "react";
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

  const [name, setName] = useState("Blessed Ventures");
  const [logo, setLogo] = useState("");
  const [logoFailed, setLogoFailed] = useState(false);

  // The video only loads on large screens, and not for people who asked for less motion or less data
  const [panel, setPanel] = useState<"none" | "photo" | "video">("none");
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saver = (navigator as any).connection?.saveData === true;
    setPanel(wide ? (calm || saver ? "photo" : "video") : "none");

    // Company name and logo come from Settings (this also wakes the server before you sign in)
    fetch(`${API}/api/settings`)
      .then(r => r.json())
      .then(d => {
        if (d && !d.error) {
          if (d.company_name) setName(d.company_name);
          if (d.logo_url) setLogo(d.logo_url);
        }
      })
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, method }),
      });
      const data = await res.json();

      if (data.error) {
        setError(data.error);
      } else if (data.requires_otp) {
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

  const inputClass =
    "w-full rounded-lg border border-[#C9DCD2] bg-white px-4 py-3 text-[15px] text-[#10261F] placeholder:text-[#8AA398] focus:outline-none focus:border-[#0F6E56] focus:ring-2 focus:ring-[#0F6E56]/20";

  return (
    <div className="bv-body min-h-screen bg-[#EEF5F0] text-[#10261F] lg:grid lg:grid-cols-2">
      <style>{`
        .bv-heading { font-family: ui-serif, "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif; letter-spacing: -0.02em; }
        .bv-body { font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
        .bv-body a:focus-visible, .bv-body button:focus-visible { outline: 3px solid #F2C14E; outline-offset: 2px; }
      `}</style>

      {/* ── Sign-in side ── */}
      <main className="flex flex-col justify-between min-h-screen px-6 sm:px-12 py-8">
        <header>
          <button onClick={() => router.push("/?home=1")} className="flex items-center gap-3" aria-label={`${name} website`}>
            {logo && !logoFailed ? (
              <img src={logo} alt="" className="w-9 h-9 rounded-md object-cover" onError={() => setLogoFailed(true)} />
            ) : (
              <span className="grid place-items-center w-9 h-9 rounded-md bg-[#04342C] text-[#F2C14E] font-bold bv-heading">
                {name.charAt(0).toUpperCase()}
              </span>
            )}
            <span className="bv-heading text-lg font-semibold text-[#04342C]">{name}</span>
          </button>
        </header>

        <div className="w-full max-w-sm mx-auto my-10">
          <h1 className="bv-heading text-4xl sm:text-5xl font-semibold text-[#04342C] leading-[1.05]">Welcome back</h1>
          <p className="mt-4 text-[#2F4A40] leading-relaxed">Sign in to manage loans, customers and payments.</p>

          <form onSubmit={handleLogin} className="mt-8 space-y-5">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-[#2F4A40] mb-1.5">Email address</label>
              <input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com" autoComplete="email" required className={inputClass} />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="block text-sm font-medium text-[#2F4A40]">Password</label>
                <button type="button" onClick={() => router.push("/forgot-password")}
                  className="text-sm text-[#0F6E56] underline underline-offset-4 hover:text-[#04342C]">Forgot password?</button>
              </div>
              <div className="relative">
                <input id="password" type={showPassword ? "text" : "password"} value={password}
                  onChange={e => setPassword(e.target.value)} placeholder="Your password"
                  autoComplete="current-password" required className={`${inputClass} pr-16`} />
                <button type="button" onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[#587067] hover:text-[#04342C]"
                  aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-[#2F4A40] mb-1.5">Send my verification code by</p>
              <div className="grid grid-cols-2 gap-2">
                {(["email", "sms"] as const).map(m => (
                  <button key={m} type="button" onClick={() => setMethod(m)} aria-pressed={method === m}
                    className={`rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors ${
                      method === m
                        ? "border-[#04342C] bg-[#04342C] text-white"
                        : "border-[#C9DCD2] bg-white text-[#2F4A40] hover:border-[#0F6E56]"
                    }`}>
                    {m === "email" ? "Email" : "SMS"}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm px-4 py-3">
                {error}
              </div>
            )}

            <button type="submit" disabled={loading}
              className="w-full rounded-full bg-[#04342C] text-white py-3 font-semibold hover:bg-[#0F6E56] transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#587067]">
          <span>Protected by two-step verification.</span>
          <button onClick={() => router.push("/?home=1")} className="underline underline-offset-4 hover:text-[#0F6E56]">Back to website</button>
        </footer>
      </main>

      {/* ── Video side (large screens only) ── */}
      <aside className="hidden lg:block h-screen sticky top-0 p-4">
        <div className="relative h-full rounded-2xl overflow-hidden bg-[#04342C]">
          {panel === "video" && !videoFailed ? (
            <video
              className="absolute inset-0 w-full h-full object-cover"
              autoPlay muted loop playsInline preload="auto"
              poster="/images/login-poster.jpg"
              aria-hidden="true" tabIndex={-1}
            >
              <source src="/videos/login.mp4" type="video/mp4" onError={() => setVideoFailed(true)} />
            </video>
          ) : (
            <img src="/images/login-poster.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" />
          )}
          <div className="absolute left-6 right-6 bottom-6 rounded-lg bg-[#04342C]/85 backdrop-blur-sm px-5 py-4 text-white">
            <p className="bv-heading text-xl font-semibold leading-snug">Loans, payments and customers, all in one place.</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
