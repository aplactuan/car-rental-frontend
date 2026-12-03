"use client";

import { useCallback, useEffect, useState } from "react";

function extractErrorMessage(data) {
  if (!data || typeof data !== "object") return "";
  if (typeof data.error === "string" && data.error) return data.error;
  if (typeof data.message === "string" && data.message) return data.message;
  if (Array.isArray(data.errors) && data.errors[0]?.detail) return String(data.errors[0].detail);
  return "";
}

function formatBytes(size) {
  const value = Number(size);
  if (!Number.isFinite(value)) return "";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function formatWhen(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || "";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function BackupsPage() {
  const [backups, setBackups] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [activeFilename, setActiveFilename] = useState("");
  const [restoreFilename, setRestoreFilename] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [isRestoring, setIsRestoring] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadBackups = useCallback(async () => {
    setError("");
    const res = await fetch("/api/v1/backups", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(extractErrorMessage(data) || "Could not load backups.");
    }
    setBackups(Array.isArray(data.data) ? data.data : []);
  }, []);

  useEffect(() => {
    let current = true;

    loadBackups()
      .catch((loadError) => {
        if (current) setError(loadError.message);
      })
      .finally(() => {
        if (current) setIsLoading(false);
      });

    return () => {
      current = false;
    };
  }, [loadBackups]);

  async function handleCreate() {
    setError("");
    setMessage("");
    setIsCreating(true);
    try {
      const res = await fetch("/api/v1/backups", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(extractErrorMessage(data) || "Could not create a backup.");
        return;
      }
      setMessage(`Database backup ${data?.data?.filename || ""} is stored in the backup bucket.`.trim());
      await loadBackups();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleDownload(filename) {
    setError("");
    setMessage("");
    setActiveFilename(filename);
    try {
      const res = await fetch(`/api/v1/backups/${encodeURIComponent(filename)}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(extractErrorMessage(data) || "Could not download that backup.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setActiveFilename("");
    }
  }

  async function handleRestore(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (confirmText !== "RESTORE") {
      setError("Type RESTORE to replace the live database.");
      return;
    }

    setIsRestoring(true);
    try {
      const res = await fetch(
        `/api/v1/backups/${encodeURIComponent(restoreFilename)}/restore`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirm: "RESTORE" }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(extractErrorMessage(data) || "Could not restore that backup.");
        return;
      }
      const restoredFiles = data?.data?.restored_files;
      setMessage(
        `Restored ${restoreFilename}. ${restoredFiles || 0} missing file${restoredFiles === 1 ? "" : "s"} copied back from the last 30 days. You may need to sign in again.`,
      );
      setRestoreFilename("");
      setConfirmText("");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsRestoring(false);
    }
  }

  return (
    <div className="w-full min-w-0">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">Backups</h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-500">
            Back up now saves the database only. The daily backup uses the separate backup bucket. Uploaded files stay in the media bucket, and replaced or deleted files are kept for 30 days.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreate}
          disabled={isCreating}
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isCreating ? "Backing up..." : "Back up now"}
        </button>
      </div>

      {error ? (
        <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      ) : null}
      {message ? (
        <p className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>
      ) : null}

      <section className="mt-8 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
        {isLoading ? (
          <p className="px-4 py-8 text-sm text-zinc-500">Loading backups...</p>
        ) : backups.length === 0 ? (
          <p className="px-4 py-8 text-sm text-zinc-500">No backups yet. The daily backup runs at 02:00 UTC.</p>
        ) : (
          <ul className="divide-y divide-zinc-200">
            {backups.map((backup) => (
              <li key={backup.filename} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-900">{backup.filename}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {formatWhen(backup.created_at)}
                    {backup.size != null ? ` · ${formatBytes(backup.size)}` : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownload(backup.filename)}
                    disabled={activeFilename === backup.filename}
                    className="inline-flex min-h-10 items-center rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-60"
                  >
                    {activeFilename === backup.filename ? "Downloading..." : "Download"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRestoreFilename(backup.filename);
                      setConfirmText("");
                      setError("");
                    }}
                    className="inline-flex min-h-10 items-center rounded-md border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
                  >
                    Restore
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {restoreFilename ? (
        <form onSubmit={handleRestore} className="mt-6 max-w-xl rounded-xl border border-red-200 bg-white p-4 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-zinc-900">Restore {restoreFilename}</h2>
          <p className="mt-2 text-sm text-zinc-600">
            This replaces the live database. Missing uploads from the last 30 days are copied back to S3. Current sessions may stop working.
          </p>
          <label className="mt-4 block text-xs font-medium text-zinc-700" htmlFor="restore-confirm">
            Type RESTORE to continue
          </label>
          <input
            id="restore-confirm"
            value={confirmText}
            onChange={(event) => setConfirmText(event.target.value)}
            autoComplete="off"
            className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-red-600 focus:ring-2 focus:ring-red-100"
          />
          <div className="mt-4 flex gap-2">
            <button
              type="submit"
              disabled={isRestoring || confirmText !== "RESTORE"}
              className="inline-flex min-h-11 items-center rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isRestoring ? "Restoring..." : "Replace live database"}
            </button>
            <button
              type="button"
              onClick={() => {
                setRestoreFilename("");
                setConfirmText("");
              }}
              className="inline-flex min-h-11 items-center rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
