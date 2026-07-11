import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useLogin } from "@/api/hooks";
import { errMessage } from "@/api/client";
import { ErrorNote } from "@/components/primitives";

export default function Login() {
  const login = useLogin();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await login.mutateAsync({ email, password });
      // RequireAuth stashes where the user was headed before bouncing them
      // here (see App.tsx) — send them back instead of always to Dashboard.
      const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname;
      navigate(from ?? "/dashboard");
    } catch (err) {
      setError(errMessage(err));
    }
  }

  return (
    <div className="mx-auto max-w-sm pt-12">
      <h1 className="mb-1 font-mono text-2xl font-bold uppercase tracking-tight">Login</h1>
      <p className="label mb-6">Access your ladders</p>
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      <form onSubmit={submit} className="space-y-4">
        <input className="input" type="email" placeholder="EMAIL" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="input" type="password" placeholder="PASSWORD" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="btn btn-accent w-full" disabled={login.isPending}>
          {login.isPending ? "…" : "Login"}
        </button>
      </form>
      <p className="mt-4 font-mono text-xs text-muted">
        No account?{" "}
        <Link to="/register" className="text-accent">
          Register
        </Link>
      </p>
    </div>
  );
}
