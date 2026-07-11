import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCreateTeam } from "@/api/hooks";
import { errMessage } from "@/api/client";
import { ErrorNote, SectionLabel } from "@/components/primitives";

export default function CreateTeam() {
  const create = useCreateTeam();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [logo, setLogo] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const team = await create.mutateAsync({
        name,
        tag,
        logo_url: logo || undefined,
      });
      navigate(`/teams/${team.id}`);
    } catch (err) {
      setError(errMessage(err));
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <SectionLabel>Create Team</SectionLabel>
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="label mb-1 block">Team Name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">
          <span className="label mb-1 block">Tag (max 6)</span>
          <input
            className="input"
            value={tag}
            maxLength={6}
            onChange={(e) => setTag(e.target.value.toUpperCase())}
            placeholder="NRG"
          />
        </label>
        <label className="block">
          <span className="label mb-1 block">Logo URL (optional)</span>
          <input className="input" value={logo} onChange={(e) => setLogo(e.target.value)} />
        </label>
        <button className="btn btn-accent w-full" disabled={create.isPending}>
          {create.isPending ? "Creating…" : "Create Team"}
        </button>
      </form>
    </div>
  );
}
