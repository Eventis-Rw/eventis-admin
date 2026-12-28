"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Eye, EyeOff, Trash2, Upload, X } from "lucide-react";

import { AuditTable } from "@/components/eventis/audit-table";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  changeMyPasswordAction,
  revokeMySessionsAction,
} from "@/lib/eventis/console-actions";
import type { AdminAccountProfile } from "@/lib/eventis/console-settings";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AuditEntry } from "@/types";

export type SettingsTab = "account" | "audit";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export function SettingsWorkspace({
  account,
  auditEntries,
  canReadAudit,
  initialTab,
}: {
  account: AdminAccountProfile;
  auditEntries: AuditEntry[] | null;
  canReadAudit: boolean;
  initialTab?: SettingsTab;
}) {
  const router = useRouter();
  const availableTabs: { id: SettingsTab; label: string; count?: number }[] = [
    { id: "account", label: "My account" },
    ...(canReadAudit
      ? [
          {
            id: "audit" as const,
            label: "Audit log",
            count: auditEntries?.length ?? 0,
          },
        ]
      : []),
  ];

  const defaultTab =
    initialTab && availableTabs.some((t) => t.id === initialTab)
      ? initialTab
      : "account";
  const [tab, setTab] = useState<SettingsTab>(defaultTab);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const actorDisplay =
    account.displayName || account.email || account.phone || "Administrator";
  const roleLabel = account.unrestricted
    ? "Super Admin"
    : account.consoleRoleName || "Staff";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Settings</h1>
          <p className="text-xs text-muted-foreground">
            {actorDisplay} · {roleLabel}
          </p>
        </div>
      </div>

      {notice ? (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs font-medium",
            notice.ok
              ? "border-success/25 bg-success-soft text-success"
              : "border-destructive/25 bg-destructive-soft text-destructive",
          )}
        >
          <span>{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            className="opacity-80 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <Card>
        <div className="flex items-center justify-between gap-4 border-b border-border px-4 sm:px-5">
          <div
            role="tablist"
            aria-label="Settings sections"
            className="flex items-center gap-5 overflow-x-auto"
          >
            {availableTabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setTab(item.id);
                    setNotice(null);
                  }}
                  className={cn(
                    "relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap py-3.5 text-sm font-semibold transition-colors",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span>{item.label}</span>
                  {item.count !== undefined ? (
                    <span
                      className={cn(
                        "rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                        active
                          ? "bg-surface text-foreground"
                          : "bg-surface/60 text-muted-foreground",
                      )}
                    >
                      {fmtNumber(item.count)}
                    </span>
                  ) : null}
                  {active ? (
                    <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-primary" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {tab === "account" ? (
          <MyAccountSection
            account={account}
            onFeedback={(fb) => {
              setNotice(fb);
              if (fb.ok) router.refresh();
            }}
          />
        ) : null}

        {tab === "audit" && canReadAudit ? (
          auditEntries ? (
            <AuditTable entries={auditEntries} embedded />
          ) : (
            <div className="p-6 text-xs text-destructive">
              Could not load the audit log right now.
            </div>
          )
        ) : null}
      </Card>
    </div>
  );
}

function MyAccountSection({
  account,
  onFeedback,
}: {
  account: AdminAccountProfile;
  onFeedback: (result: { ok: boolean; message: string }) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(account.displayName ?? "");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, startSavingPassword] = useTransition();

  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [revokingSessions, startRevoking] = useTransition();

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const currentPhotoSrc = removeAvatar ? null : (previewUrl ?? account.avatarUrl);
  const trimmedName = name.trim();
  const profileDirty =
    Boolean(selectedFile) ||
    (removeAvatar && Boolean(account.avatarUrl)) ||
    trimmedName !== (account.displayName ?? "").trim();

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!ALLOWED_AVATAR_MIMES.has(file.type)) {
      onFeedback({
        ok: false,
        message: "Select a JPG, PNG, WebP, GIF, or AVIF image.",
      });
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      onFeedback({ ok: false, message: "Profile image must be 5 MB or smaller." });
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setRemoveAvatar(false);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      onFeedback({
        ok: false,
        message: "Display name must be between 2 and 60 characters.",
      });
      return;
    }
    setSavingProfile(true);
    try {
      const formData = new FormData();
      formData.set("displayName", trimmedName);
      if (selectedFile) formData.set("avatar_image", selectedFile);
      else if (removeAvatar) formData.set("removeAvatar", "true");

      const res = await fetch("/api/profile", { method: "PATCH", body: formData });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        onFeedback({
          ok: false,
          message: payload.error ?? "Could not update your profile.",
        });
        return;
      }
      setSelectedFile(null);
      setRemoveAvatar(false);
      onFeedback({ ok: true, message: "Profile updated." });
    } catch {
      onFeedback({ ok: false, message: "Network error while saving your profile." });
    } finally {
      setSavingProfile(false);
    }
  }

  function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 12) {
      onFeedback({
        ok: false,
        message: "New password must be at least 12 characters.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      onFeedback({ ok: false, message: "New password and confirmation do not match." });
      return;
    }
    startSavingPassword(async () => {
      const res = await changeMyPasswordAction({ currentPassword, newPassword });
      onFeedback(res);
      if (res.ok) {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
    });
  }

  function handleRevokeSessions() {
    startRevoking(async () => {
      const res = await revokeMySessionsAction();
      setConfirmRevoke(false);
      onFeedback(res);
    });
  }

  const label = trimmedName || account.email || account.phone || "Admin";

  return (
    <div className="grid gap-6 p-5 lg:grid-cols-2 lg:gap-8">
      {/* Left: Profile */}
      <form onSubmit={handleSaveProfile} className="flex flex-col justify-between space-y-4">
        <div className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
            Profile
          </h2>

          <div className="flex flex-wrap items-center gap-3.5">
            <div className="relative shrink-0">
              <Avatar
                name={label}
                src={currentPhotoSrc}
                className="h-12 w-12 rounded-full text-sm ring-1 ring-border"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={savingProfile}
                aria-label="Upload profile photo"
                className="absolute -bottom-0.5 -right-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-border bg-card text-foreground shadow hover:bg-muted"
              >
                <Camera className="h-2.5 w-2.5" aria-hidden />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={savingProfile}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                {currentPhotoSrc ? "Change photo" : "Upload photo"}
              </Button>
              {currentPhotoSrc ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={savingProfile}
                  onClick={() => {
                    if (previewUrl) URL.revokeObjectURL(previewUrl);
                    setPreviewUrl(null);
                    setSelectedFile(null);
                    setRemoveAvatar(true);
                  }}
                  className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </Button>
              ) : null}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block space-y-1.5 text-xs font-semibold text-foreground">
              <span>Display name</span>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={60}
                required
                disabled={savingProfile}
              />
            </label>
            <div className="space-y-1.5 text-xs">
              <span className="block font-semibold text-muted-foreground">Email</span>
              <p className="flex h-10 items-center truncate rounded-lg border border-border/60 bg-surface/35 px-3 text-sm text-foreground/85">
                {account.email || "—"}
              </p>
            </div>
            <div className="space-y-1.5 text-xs">
              <span className="block font-semibold text-muted-foreground">Phone</span>
              <p className="flex h-10 items-center truncate rounded-lg border border-border/60 bg-surface/35 px-3 font-mono text-xs text-foreground/85">
                {account.phone || "—"}
              </p>
            </div>
            <div className="space-y-1.5 text-xs">
              <span className="block font-semibold text-muted-foreground">Role</span>
              <p className="flex h-10 items-center truncate rounded-lg border border-border/60 bg-surface/35 px-3 text-sm font-medium text-foreground">
                {account.unrestricted
                  ? "Super Admin"
                  : account.consoleRoleName || "Staff"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <Button
            type="submit"
            size="sm"
            loading={savingProfile}
            disabled={!profileDirty || trimmedName.length < 2}
          >
            Save profile
          </Button>
        </div>
      </form>

      {/* Right: Password & Sessions */}
      <div className="space-y-5 border-t border-border/70 pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
        <form onSubmit={handleChangePassword} className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
              Password
            </h2>
            <button
              type="button"
              onClick={() => setShowPasswords((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              {showPasswords ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              {showPasswords ? "Hide" : "Show"}
            </button>
          </div>

          <label className="block space-y-1.5 text-xs font-semibold text-foreground">
            <span>Current password</span>
            <Input
              type={showPasswords ? "text" : "password"}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
              disabled={savingPassword}
            />
          </label>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block space-y-1.5 text-xs font-semibold text-foreground">
              <span>New password</span>
              <Input
                type={showPasswords ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                minLength={12}
                placeholder="Min 12 characters"
                required
                disabled={savingPassword}
              />
            </label>
            <label className="block space-y-1.5 text-xs font-semibold text-foreground">
              <span>Confirm password</span>
              <Input
                type={showPasswords ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                minLength={12}
                required
                disabled={savingPassword}
              />
            </label>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              loading={savingPassword}
              disabled={
                !currentPassword ||
                newPassword.length < 12 ||
                newPassword !== confirmPassword
              }
            >
              Update password
            </Button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-foreground tabular-nums">
              Active sessions ({fmtNumber(account.activeSessions)})
            </p>
            <p className="text-xs text-muted-foreground">
              {account.lastSeenAt
                ? `Last active ${fmtDateTime(account.lastSeenAt)}`
                : "Sign out all browsers and devices"}
            </p>
          </div>

          {confirmRevoke ? (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="destructive"
                loading={revokingSessions}
                onClick={handleRevokeSessions}
              >
                Confirm
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={revokingSessions}
                onClick={() => setConfirmRevoke(false)}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setConfirmRevoke(true)}
            >
              Sign out all devices
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
