import { useState } from "react";
import { useAuth } from "./AuthContext.tsx";

export function LoginPage() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setInfo(""); setLoading(true);

    if (mode === "login") {
      const { error: err } = await signIn(email, password);
      if (err) setError(err);
    } else {
      const { error: err } = await signUp(email, password);
      if (err) setError(err);
      else setInfo("Check your email to confirm your account, then sign in.");
    }
    setLoading(false);
  };

  const inp = "w-full rounded-xl border border-[#0A1628]/15 bg-[#F8F6F0] px-4 py-2.5 text-sm text-[#0A1628] placeholder-[#0A1628]/30 focus:outline-none focus:ring-2 focus:ring-[#C79A2B]/40";

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F6F0]">
      <div className="w-full max-w-sm space-y-6">
        {/* Logo */}
        <div className="text-center">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0A1628] mb-4">
            <span className="text-[#C79A2B] font-serif text-xl font-bold">R</span>
          </div>
          <h1 className="font-serif text-2xl text-[#0A1628]">RealEstate ERP</h1>
          <p className="mt-1 text-sm text-[#0A1628]/50">
            {mode === "login" ? "Sign in to your workspace" : "Create your account"}
          </p>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-[#0A1628]/10 bg-white p-8 shadow-sm">
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0A1628]/50 uppercase tracking-wider">Email</label>
              <input
                className={inp} type="email" required autoComplete="email"
                value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0A1628]/50 uppercase tracking-wider">Password</label>
              <input
                className={inp} type="password" required autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-700">{error}</p>
            )}
            {info && (
              <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-700">{info}</p>
            )}

            <button
              type="submit" disabled={loading}
              className="w-full rounded-xl bg-[#0A1628] py-2.5 text-sm font-semibold text-white hover:bg-[#C79A2B] transition disabled:opacity-50"
            >
              {loading ? "Please wait…" : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-[#0A1628]/50">
            {mode === "login" ? "Don't have an account? " : "Already have an account? "}
            <button
              onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); setInfo(""); }}
              className="font-semibold text-[#C79A2B] hover:underline"
            >
              {mode === "login" ? "Sign up" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
