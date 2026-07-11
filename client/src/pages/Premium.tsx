import { useBilling, useBillingActions, useChangeUsername } from "@/api/hooks";
import { errMessage } from "@/api/client";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ErrorNote, SectionLabel, Skeleton, Th } from "@/components/primitives";

const PERKS = [
  ["Dispute resolution", "Community / slow", "Staff-reviewed, <6h"],
  ["Open challenges", "3 max", "10 max"],
  ["Roster-lock leave", "Blocked", "Allowed"],
  ["Double XP days", "Buy with credits", "1 free / month"],
  ["Match presets", "—", "Saved setups"],
  ["Instant eligibility", "24h cooldown", "No cooldown"],
  ["Profile customization", "Basic", "Extended"],
] as const;

const CREDIT_PACKS = [100, 250, 500, 1000];

export default function Premium() {
  const { data, isLoading } = useBilling();
  const { checkout, subscribe, cancel, activateDoubleXp } = useBillingActions();
  const changeUsername = useChangeUsername();
  const [err, setErr] = useState("");
  const [newName, setNewName] = useState("");
  const [nameMsg, setNameMsg] = useState("");
  const [params, setParams] = useSearchParams();
  const checkoutState = params.get("checkout");

  // Clear the ?checkout= flag from the URL once shown, so a refresh doesn't
  // keep re-displaying the banner.
  useEffect(() => {
    if (checkoutState) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isLoading) return <Skeleton className="h-64" />;
  const premium = data?.premium;
  const credits = data?.credits ?? 0;
  const live = data?.liveBilling ?? false;

  // Stripe checkout/subscribe hand back a { url } to redirect to instead of
  // resolving immediately — the purchase itself lands via webhook.
  const wrap = (fn: () => Promise<unknown>) => async () => {
    setErr("");
    try {
      const result = (await fn()) as { url?: string } | undefined;
      if (result?.url) window.location.href = result.url;
    } catch (e) {
      setErr(errMessage(e));
    }
  };

  return (
    <div>
      <div className="mb-1 flex items-center gap-2">
        <div className="label">// Store</div>
        <span
          className={`border px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest ${
            live ? "border-acid text-acid" : "border-orange text-orange"
          }`}
        >
          {live ? "Live billing" : "DEMO — no real charges"}
        </span>
      </div>
      <h1 className="mb-6 font-mono text-3xl font-bold uppercase tracking-tight text-paper">
        Premium & Credits
      </h1>

      {checkoutState === "success" && (
        <div className="mb-4 border border-acid px-4 py-3 font-mono text-xs text-acid">
          Payment received — this updates within a few seconds once Stripe confirms it.
        </div>
      )}
      {checkoutState === "cancelled" && (
        <div className="mb-4 border border-line px-4 py-3 font-mono text-xs text-muted">
          Checkout cancelled — nothing was charged.
        </div>
      )}
      {err && <div className="mb-4"><ErrorNote message={err} /></div>}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Premium */}
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <SectionLabel>Premium</SectionLabel>
            {premium?.is_premium && (
              <span className="font-mono text-xs text-accent">
                ♛ ACTIVE · {premium.plan}
              </span>
            )}
          </div>
          {premium?.is_premium ? (
            <>
              <p className="mb-4 font-mono text-xs text-muted">
                Expires {premium.expires_at?.slice(0, 10)}
              </p>
              <button className="btn btn-danger" onClick={wrap(() => cancel.mutateAsync())}>
                <span>Cancel Subscription</span>
              </button>
            </>
          ) : (
            <div className="flex flex-wrap gap-3">
              <button className="btn btn-accent" onClick={wrap(() => subscribe.mutateAsync("monthly"))}>
                <span>Monthly</span>
              </button>
              <button className="btn btn-accent" onClick={wrap(() => subscribe.mutateAsync("quarterly"))}>
                <span>Quarterly</span>
              </button>
            </div>
          )}
        </div>

        {/* Credits */}
        <div className="card p-6">
          <SectionLabel>Credits</SectionLabel>
          <div className="mb-4 font-mono text-3xl font-bold text-accent">{credits}</div>
          <div className="flex flex-wrap gap-2">
            {CREDIT_PACKS.map((n) => (
              <button
                key={n}
                className="btn btn-ghost btn-sm"
                onClick={wrap(() => checkout.mutateAsync(n))}
              >
                <span>+{n}</span>
              </button>
            ))}
          </div>
          <button
            className="btn btn-ghost mt-4"
            onClick={wrap(() => activateDoubleXp.mutateAsync())}
          >
            <span>Activate 24h Double XP</span>
          </button>
        </div>
      </div>

      {/* Account: username change */}
      <div className="mt-8">
        <SectionLabel>Account</SectionLabel>
        <div className="card flex flex-wrap items-end gap-3 p-5">
          <div className="flex-1">
            <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
              Change username ({premium?.is_premium ? Math.round(25 / 2) : 25} credits · old name reserved 30 days)
            </div>
            <input
              className="input"
              placeholder="new_username"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          <button
            className="btn btn-ghost"
            disabled={!newName || changeUsername.isPending}
            onClick={async () => {
              setErr("");
              setNameMsg("");
              try {
                const r = await changeUsername.mutateAsync(newName);
                setNameMsg(`Renamed to ${r.username} (−${r.cost} credits)`);
                setNewName("");
              } catch (e) {
                setErr(errMessage(e));
              }
            }}
          >
            <span>{changeUsername.isPending ? "Saving…" : "Rename"}</span>
          </button>
          {nameMsg && <div className="w-full font-mono text-xs text-accent">{nameMsg}</div>}
        </div>
      </div>

      {/* Perks */}
      <div className="mt-8">
        <SectionLabel>Free vs Premium</SectionLabel>
        <div className="overflow-x-auto border border-line">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-surface text-left">
                <Th>Feature</Th>
                <Th>Free</Th>
                <Th className="text-accent">Premium</Th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {PERKS.map(([feature, free, prem]) => (
                <tr key={feature} className="border-t border-line">
                  <td className="px-3 py-2 text-paper">{feature}</td>
                  <td className="px-3 py-2 text-muted">{free}</td>
                  <td className="px-3 py-2 text-accent">{prem}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ledger */}
      {(data?.transactions?.length ?? 0) > 0 && (
        <div className="mt-8">
          <SectionLabel>Credit History</SectionLabel>
          <div className="overflow-x-auto border border-line">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-surface text-left">
                  <Th>When</Th>
                  <Th>Type</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>Note</Th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {data!.transactions.map((t) => (
                  <tr key={t.id} className="border-t border-line">
                    <td className="px-3 py-2 text-[11px] text-muted">{t.created_at.slice(0, 16).replace("T", " ")}</td>
                    <td className="px-3 py-2 text-[11px] text-muted">{t.type}</td>
                    <td className={`px-3 py-2 text-right font-bold ${t.amount >= 0 ? "text-status-completed" : "text-status-disputed"}`}>
                      {t.amount >= 0 ? "+" : ""}
                      {t.amount}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-muted">{t.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
