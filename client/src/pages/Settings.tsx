import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  useChangeUsername,
  useMe,
  useUpdateMe,
  useUploadAvatar,
  useUploadHeaderPhoto,
} from "@/api/hooks";
import { errMessage } from "@/api/client";
import { ErrorNote, SectionLabel, Skeleton } from "@/components/primitives";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export default function Settings() {
  const { data: me, isLoading } = useMe();
  const updateMe = useUpdateMe();
  const changeUsername = useChangeUsername();
  const uploadAvatar = useUploadAvatar();
  const uploadHeaderPhoto = useUploadHeaderPhoto();

  const [gamertag, setGamertag] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");

  if (isLoading || !me) return <Skeleton className="h-64" />;

  const gt = gamertag ?? me.gamertag ?? "";

  const saveGamertag = async () => {
    setErr("");
    setNotice("");
    try {
      await updateMe.mutateAsync({ gamertag: gt || undefined });
      setNotice("Profile saved.");
    } catch (e) {
      setErr(errMessage(e));
    }
  };

  const pickPhoto = async (file: File, upload: ReturnType<typeof useUploadAvatar>) => {
    setErr("");
    setNotice("");
    if (file.size > MAX_PHOTO_BYTES) {
      setErr("Image is too large (max 5MB).");
      return;
    }
    try {
      await upload.mutateAsync(file);
      setNotice("Photo updated.");
    } catch (e) {
      setErr(errMessage(e));
    }
  };

  const rename = async () => {
    setErr("");
    setNotice("");
    try {
      const r = await changeUsername.mutateAsync(newName);
      setNotice(`Renamed to ${r.username} (−${r.cost} credits).`);
      setNewName("");
    } catch (e) {
      setErr(errMessage(e));
    }
  };

  return (
    <div className="max-w-2xl">
      <div className="label mb-1">Account</div>
      <h1 className="mb-8 font-display text-3xl font-bold uppercase tracking-tight text-paper">
        Account Settings
      </h1>

      {err && <div className="mb-4"><ErrorNote message={err} /></div>}
      {notice && (
        <div className="mb-4 border border-line px-3 py-2 font-mono text-xs uppercase tracking-[0.12em] text-paper">
          {notice}
        </div>
      )}

      {/* Profile */}
      <SectionLabel>Profile</SectionLabel>
      <div className="mb-10 space-y-4">
        <Field label="Username">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm text-paper">{me.username}</span>
            {me.is_premium && <span className="text-xs text-muted">♛ Premium</span>}
          </div>
        </Field>
        <Field label="Gamertag">
          <div className="flex flex-wrap items-center gap-2">
            <input className="input" value={gt} onChange={(e) => setGamertag(e.target.value)} placeholder="Your in-game name" />
            <button className="btn btn-accent" disabled={updateMe.isPending} onClick={saveGamertag}>
              <span>{updateMe.isPending ? "Saving…" : "Save"}</span>
            </button>
          </div>
        </Field>

        <Field label="Header Photo">
          <PhotoPicker
            previewClassName="h-24 w-full"
            previewStyle={
              me.header_photo_url ? { backgroundImage: `url(${me.header_photo_url})` } : undefined
            }
            emptyLabel="No header photo"
            pending={uploadHeaderPhoto.isPending}
            onPick={(file) => pickPhoto(file, uploadHeaderPhoto)}
          />
        </Field>

        <Field label="Profile Picture">
          <div className="flex items-center gap-3">
            <div className="relative h-16 w-16 border border-line bg-surfaceAlt">
              <div className="flex h-full w-full items-center justify-center font-mono text-xl text-accent">
                {me.username[0]?.toUpperCase()}
              </div>
              {me.avatar_url && (
                <img
                  src={me.avatar_url}
                  alt=""
                  onError={(e) => e.currentTarget.remove()}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
            </div>
            <PhotoPicker
              pending={uploadAvatar.isPending}
              onPick={(file) => pickPhoto(file, uploadAvatar)}
            />
          </div>
        </Field>
      </div>

      {/* Username change */}
      <SectionLabel>Change Username</SectionLabel>
      <div className="mb-10">
        <p className="mb-3 font-mono text-xs text-muted">
          Costs {me.is_premium ? 13 : 25} credits · old name reserved 30 days · balance {me.credits ?? 0}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input className="input max-w-xs" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="new_username" />
          <button className="btn btn-ghost" disabled={!newName || changeUsername.isPending} onClick={rename}>
            <span>{changeUsername.isPending ? "…" : "Rename"}</span>
          </button>
        </div>
      </div>

      {/* Billing */}
      <SectionLabel>Membership & Credits</SectionLabel>
      <div className="flex flex-wrap items-center justify-between gap-3 border border-line px-4 py-4">
        <div className="font-mono text-xs uppercase tracking-[0.12em] text-muted">
          {me.is_premium ? "Premium active" : "Free plan"} · {me.credits ?? 0} credits
        </div>
        <Link to="/premium" className="btn btn-ghost">
          <span>Open Store</span>
        </Link>
      </div>
    </div>
  );
}

/** File-picker button with an optional live preview well; uploads on selection. */
function PhotoPicker({
  onPick,
  pending,
  previewClassName,
  previewStyle,
  emptyLabel,
}: {
  onPick: (file: File) => void;
  pending: boolean;
  previewClassName?: string;
  previewStyle?: React.CSSProperties;
  emptyLabel?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={previewClassName ? "w-full" : "flex-1"}>
      {previewClassName && (
        <div
          className={`mb-2 flex items-center justify-center border border-line bg-surfaceAlt bg-cover bg-center ${previewClassName}`}
          style={previewStyle}
        >
          {!previewStyle && (
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted">
              {emptyLabel}
            </span>
          )}
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPick(file);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        className="btn btn-ghost"
        disabled={pending}
        onClick={() => inputRef.current?.click()}
      >
        <span>{pending ? "Uploading…" : "Choose File"}</span>
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.18em] text-muted">{label}</div>
      {children}
    </div>
  );
}
