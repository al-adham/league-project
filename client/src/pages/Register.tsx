import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useRegister } from "@/api/hooks";
import { errMessage } from "@/api/client";
import { ErrorNote } from "@/components/primitives";

export default function Register() {
  const register = useRegister();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ username: "", email: "", password: "", gamertag: "" });
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!agreed) {
      setError("You must agree to the Terms of Service and Privacy Policy to continue.");
      return;
    }
    try {
      await register.mutateAsync({
        username: form.username,
        email: form.email,
        password: form.password,
        gamertag: form.gamertag || undefined,
      });
      const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname;
      navigate(from ?? "/dashboard");
    } catch (err) {
      setError(errMessage(err));
    }
  }

  return (
    <div className="mx-auto max-w-sm pt-12">
      <h1 className="mb-1 font-mono text-2xl font-bold uppercase tracking-tight">Register</h1>
      <p className="label mb-6">Enlist in the league</p>
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      <form onSubmit={submit} className="space-y-4">
        <input className="input" placeholder="USERNAME" value={form.username} onChange={(e) => set("username", e.target.value)} />
        <input className="input" type="email" placeholder="EMAIL" value={form.email} onChange={(e) => set("email", e.target.value)} />
        <input className="input" type="password" placeholder="PASSWORD (MIN 8)" value={form.password} onChange={(e) => set("password", e.target.value)} />
        <input className="input" placeholder="GAMERTAG (OPTIONAL)" value={form.gamertag} onChange={(e) => set("gamertag", e.target.value)} />
        <label className="flex items-start gap-2 font-mono text-xs text-muted">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          <span>
            I agree to the{" "}
            <Link to="/terms" className="text-paper underline">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link to="/privacy" className="text-paper underline">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        <button className="btn btn-accent w-full" disabled={register.isPending || !agreed}>
          {register.isPending ? "…" : "Create Account"}
        </button>
      </form>
      <p className="mt-4 font-mono text-xs text-muted">
        Have an account?{" "}
        <Link to="/login" className="text-accent">
          Login
        </Link>
      </p>
    </div>
  );
}
