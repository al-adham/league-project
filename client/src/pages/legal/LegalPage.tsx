/** Shared layout for the legal pages (Terms, Privacy, Refund Policy). */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-2xl">
      <div className="label mb-1">Legal</div>
      <h1 className="mb-1 font-display text-3xl font-bold uppercase tracking-tight text-paper">
        {title}
      </h1>
      <p className="mb-8 font-mono text-xs uppercase tracking-[0.12em] text-muted">
        Last updated {updated}
      </p>
      <div className="space-y-6">{children}</div>
    </div>
  );
}

export function LegalSection({
  heading,
  children,
}: {
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-2 font-mono text-sm font-bold uppercase tracking-widest text-paper">
        {heading}
      </h2>
      <div className="space-y-2 font-mono text-xs leading-relaxed text-muted">{children}</div>
    </section>
  );
}
