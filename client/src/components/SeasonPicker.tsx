import { useSeasons } from "@/api/hooks";

/**
 * Season selector dropdown. `value` is the selected season id (or null for the
 * active/current season). Calls `onChange` with the chosen season id.
 */
export function SeasonPicker({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (seasonId: number | null) => void;
}) {
  const { data: seasons } = useSeasons();
  if (!seasons || seasons.length === 0) return null;

  const active = seasons.find((s) => s.is_active);

  return (
    <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
      <span className="text-accent">//</span> Season
      <select
        value={value ?? active?.id ?? ""}
        onChange={(e) => {
          const id = Number(e.target.value);
          onChange(active && id === active.id ? null : id);
        }}
        className="border-2 border-line bg-ink px-2 py-1 font-mono text-xs uppercase tracking-wider text-paper focus:border-accent focus:outline-none"
      >
        {seasons.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
            {s.is_active ? " • CURRENT" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
