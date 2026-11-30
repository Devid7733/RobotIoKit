"use client";

import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import Icon from "@/components/common/Icon";
import MediaPicker from "@/components/admin/MediaPicker";

const emptyStoreForm = {
  storeName: "",
  supportEmail: "",
  phoneNumber: "",
  address: "",
  locationUrl: "",
  logoUrl: ""
};

const emptyPasswordForm = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: ""
};

function isValidEmail(value) {
  if (!value) {
    return true;
  }

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function readJson(response, fallbackMessage) {
  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.ok) {
    throw new Error(payload?.message || fallbackMessage);
  }

  return payload.data;
}

function SectionCard({ icon, title, description, children, footer }) {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 text-brand-blue">
            <Icon name={icon} className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">{description}</p>
          </div>
        </div>
        {footer}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function FormField({ label, children, hint }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      <div className="mt-2">{children}</div>
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

function textInputClass(hasError = false) {
  return `w-full rounded-lg border px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-2 ${
    hasError ? "border-rose-300 focus:border-rose-400 focus:ring-rose-100" : "border-slate-200 focus:border-brand-blue focus:ring-brand-blue/10"
  }`;
}

function SaveButton({ loading, children }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="inline-flex items-center justify-center rounded-lg bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-blue/90 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? "Saving..." : children}
    </button>
  );
}

export default function AdminSettingsClient() {
  const [storeForm, setStoreForm] = useState(emptyStoreForm);
  const [passwordForm, setPasswordForm] = useState(emptyPasswordForm);
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState("");

  useEffect(() => {
    let active = true;

    async function loadSettings() {
      try {
        const response = await fetch("/api/admin/settings/status", { cache: "no-store" });
        const data = await readJson(response, "Unable to load settings.");

        if (!active) {
          return;
        }

        setStoreForm({ ...emptyStoreForm, ...(data?.store || {}) });
      } catch (loadError) {
        if (active) {
          toast.error(loadError instanceof Error ? loadError.message : "Unable to load settings.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadSettings();

    return () => {
      active = false;
    };
  }, []);

  function setStoreValue(field, value) {
    setStoreForm((current) => ({ ...current, [field]: value }));
  }

  function setPasswordValue(field, value) {
    setPasswordForm((current) => ({ ...current, [field]: value }));
  }

  async function saveSection(section, endpoint, payload, onSuccess) {
    try {
      setSavingSection(section);

      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(payload)
      });
      const data = await readJson(response, "Unable to save settings.");

      onSuccess(data);
      toast.success("Settings saved.");
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : "Unable to save settings.");
    } finally {
      setSavingSection("");
    }
  }

  function saveStore(event) {
    event.preventDefault();

    if (!isValidEmail(storeForm.supportEmail)) {
      toast.error("Enter a valid support email address.");
      return;
    }

    saveSection("store", "/api/admin/settings/store", storeForm, (data) => setStoreForm({ ...emptyStoreForm, ...data }));
  }

  function savePassword(event) {
    event.preventDefault();

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }

    if (passwordForm.newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }

    saveSection(
      "password",
      "/api/admin/settings/password",
      { currentPassword: passwordForm.currentPassword, newPassword: passwordForm.newPassword },
      () => {
        setPasswordForm(emptyPasswordForm);
        // A password change revokes every existing session, so sign in again now
        // rather than being logged out unexpectedly a few minutes later.
        toast.info("Password changed. Please sign in with your new password.");
        setTimeout(() => signOut({ callbackUrl: "/login" }), 1500);
      }
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="admin-kicker">Admin setup</p>
          <p className="admin-description max-w-3xl">Manage public store details and your admin account.</p>
        </div>
        {loading ? <span className="badge-soft badge-blue">Loading</span> : null}
      </div>

      <form onSubmit={saveStore}>
        <SectionCard
          icon="store"
          title="Store Information"
          description="Public-facing contact details used across store operations and customer support."
          footer={<SaveButton loading={savingSection === "store"}>Save Store</SaveButton>}
        >
          <div className="grid gap-5 lg:grid-cols-[1fr,280px]">
            <div className="grid gap-5 md:grid-cols-2">
              <FormField label="Store name">
                <input
                  className={textInputClass()}
                  value={storeForm.storeName}
                  onChange={(event) => setStoreValue("storeName", event.target.value)}
                  placeholder="RobotIoKit"
                />
              </FormField>
              <FormField label="Support email">
                <input
                  className={textInputClass(storeForm.supportEmail && !isValidEmail(storeForm.supportEmail))}
                  value={storeForm.supportEmail}
                  onChange={(event) => setStoreValue("supportEmail", event.target.value)}
                  placeholder="support@example.com"
                />
              </FormField>
              <FormField label="Phone number">
                <input
                  className={textInputClass()}
                  value={storeForm.phoneNumber}
                  onChange={(event) => setStoreValue("phoneNumber", event.target.value)}
                  placeholder="+855 ..."
                />
              </FormField>
              <FormField label="Address">
                <input
                  className={textInputClass()}
                  value={storeForm.address}
                  onChange={(event) => setStoreValue("address", event.target.value)}
                  placeholder="Street, city, province"
                />
                {storeForm.locationUrl ? (
                  <a
                    href={storeForm.locationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex text-xs font-semibold text-brand-blue underline decoration-brand-blue/30 underline-offset-2 hover:decoration-brand-blue"
                  >
                    Open in Google Maps
                  </a>
                ) : null}
              </FormField>
            </div>
            <MediaPicker label="Store logo" value={storeForm.logoUrl} onChange={(url) => setStoreValue("logoUrl", url)} />
          </div>
        </SectionCard>
      </form>

      <form onSubmit={savePassword}>
        <SectionCard
          icon="lock"
          title="Change Password"
          description="Update the password used to sign in to this admin account."
          footer={<SaveButton loading={savingSection === "password"}>Save Password</SaveButton>}
        >
          <div className="grid gap-5 md:grid-cols-3">
            <FormField label="Current password">
              <input
                type="password"
                className={textInputClass()}
                value={passwordForm.currentPassword}
                onChange={(event) => setPasswordValue("currentPassword", event.target.value)}
                autoComplete="current-password"
              />
            </FormField>
            <FormField label="New password" hint="At least 8 characters, 1 uppercase letter, 1 number.">
              <input
                type="password"
                className={textInputClass()}
                value={passwordForm.newPassword}
                onChange={(event) => setPasswordValue("newPassword", event.target.value)}
                autoComplete="new-password"
              />
            </FormField>
            <FormField label="Confirm new password">
              <input
                type="password"
                className={textInputClass(
                  Boolean(passwordForm.confirmPassword) && passwordForm.confirmPassword !== passwordForm.newPassword
                )}
                value={passwordForm.confirmPassword}
                onChange={(event) => setPasswordValue("confirmPassword", event.target.value)}
                autoComplete="new-password"
              />
            </FormField>
          </div>
        </SectionCard>
      </form>
    </div>
  );
}
