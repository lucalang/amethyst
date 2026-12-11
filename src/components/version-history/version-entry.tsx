"use client";

import { memo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Database,
  Gamepad2,
  GitBranch,
  Info,
  Joystick,
  LayoutGrid,
  Play,
  Puzzle,
  RotateCcw,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { findBrowserDemoSpec } from "@/lib/browser-version-demos";
import { formatChangeDate, releasePath } from "@/lib/changelog";
import type { LiveDemoRuntimeState } from "@/lib/version-demo-runtime";
import { UNAVAILABLE_CATEGORY_LABELS, type VersionCommitEntry } from "@/lib/version-history";
import { SCOPE_KIND_LABELS, type VersionScope, type VersionScopeKind } from "@/lib/version-scopes";
import { dayNumber, formatDay, type ChronoCommit } from "./chrono-timing";
import { LaunchDemoLink } from "./version-history-stage";
import { STATE_LABELS } from "./version-view";

const SCOPE_ICONS: Readonly<Record<VersionScopeKind, LucideIcon>> = {
  app: LayoutGrid,
  feature: Puzzle,
  arcade: Gamepad2,
  game: Joystick,
};

export const entryId = (shortSha: string) => `version-${shortSha}`;

export function chronoOf(commit: VersionCommitEntry): ChronoCommit {
  return {
    shortSha: commit.shortSha,
    day: dayNumber(commit.commitDate),
    time: Date.parse(commit.commitTimestamp) / 86_400_000,
    milestone: commit.milestone,
    title: commit.title,
    available: commit.state === "available",
  };
}

function demoStorageLabel(sha: string) {
  const spec = findBrowserDemoSpec(sha);
  if (!spec) return "Isolated visitor workspace";
  if (spec.surface === "app") return "Whole app in your browser · sample data";
  return spec.surface === "focus" ? "Browser-only · nothing reaches your account" : "Browser-local sample workspace";
}

/** What a demo opens: "Single game · Snake". */
function ScopeBadge({ scope }: { scope: VersionScope }) {
  const Icon = SCOPE_ICONS[scope.kind];
  return (
    <span className="ui-pill text-xs" data-tone title={`${SCOPE_KIND_LABELS[scope.kind]} · ${scope.label}`}>
      <Icon aria-hidden className="size-3 text-amethyst" />
      <span className="sr-only">{SCOPE_KIND_LABELS[scope.kind]}: </span>
      {scope.label}
    </span>
  );
}

type EntryProps = {
  commit: VersionCommitEntry;
  runtime: LiveDemoRuntimeState | undefined;
  open: boolean;
  onToggle: (shortSha: string) => void;
  /** The visitor is about to leave for this version's demo. */
  onLeave: (shortSha: string) => void;
};

/** One version: a short line to scan, with everything else about it one click away. */
export const VersionEntry = memo(function VersionEntry({ commit, runtime, open, onToggle, onLeave }: EntryProps) {
  const id = entryId(commit.shortSha);
  const demoUrl = runtime?.online ? runtime.demoUrl : null;
  const date = formatDay(dayNumber(commit.commitDate));
  return (
    <li id={id} className="vl-entry" data-open={open} data-milestone={Boolean(commit.milestone)}>
      <div className="vl-row">
        <span className="vl-stamp">
          <time dateTime={commit.commitDate}>{date.slice(0, 6)}</time>
          <span className="vl-stamp-sha">{commit.shortSha}</span>
        </span>
        <h4 className="vl-name">
          <button type="button" className="vl-toggle" aria-expanded={open} aria-controls={`${id}-details`} onClick={() => onToggle(commit.shortSha)}>
            {commit.milestone ? (
              <>
                <span className="vl-milestone">
                  <Sparkles aria-hidden className="size-3.5" />
                  {commit.milestone}
                </span>
                <span className="vl-title">{commit.title}</span>
              </>
            ) : (
              <span className="vl-title">{commit.title}</span>
            )}
          </button>
        </h4>
        <span className="vl-scope">
          {commit.state === "available" && commit.scope ? <ScopeBadge scope={commit.scope} /> : null}
          {commit.state !== "available" ? <span className="ui-pill text-xs">No demo</span> : null}
        </span>
        <span className="vl-action">
          {demoUrl ? (
            <Button asChild size="sm" className="vl-launch">
              <LaunchDemoLink commit={chronoOf(commit)} href={demoUrl} aria-label={`Launch demo of ${commit.milestone ?? commit.title}`} onClick={() => onLeave(commit.shortSha)}>
                <Play aria-hidden className="size-3.5" />
                Launch
              </LaunchDemoLink>
            </Button>
          ) : commit.state === "available" ? (
            <span className="vl-lamp" data-state="offline">
              <span aria-hidden className="vl-bulb" />
              Offline
            </span>
          ) : null}
        </span>
        <ChevronDown aria-hidden className="vl-chevron size-4" />
      </div>
      {open ? <VersionDetails id={`${id}-details`} commit={commit} demoUrl={demoUrl} onLeave={onLeave} /> : null}
    </li>
  );
});

function VersionDetails({ id, commit, demoUrl, onLeave }: { id: string; commit: VersionCommitEntry; demoUrl: string | null; onLeave: (shortSha: string) => void }) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [resetting, setResetting] = useState(false);
  const { scope } = commit;
  const playable = commit.state === "available";

  async function copySha() {
    try {
      await navigator.clipboard.writeText(commit.sha);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy commit SHA.");
    }
  }

  async function resetDemo() {
    setResetting(true);
    try {
      const res = await fetch("/api/version-history/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sha: commit.sha }),
        signal: AbortSignal.timeout(5000),
      });
      const payload = (await res.json().catch(() => null)) as { ok?: boolean; resetUrl?: string; error?: { message?: string } } | null;
      if (!res.ok || !payload?.ok || !payload.resetUrl) {
        toast.error(payload?.error?.message ?? `Could not reset demo for ${commit.shortSha}.`);
        return;
      }
      setConfirming(false);
      onLeave(commit.shortSha);
      window.location.assign(payload.resetUrl);
    } catch {
      toast.error(`Could not reach demo service for ${commit.shortSha}.`);
    } finally {
      setResetting(false);
    }
  }

  return (
    <div id={id} className="vl-details">
      {commit.summary ? <p className="text-foreground/85">{commit.summary}</p> : null}

      {commit.releaseDescription ? (
        <p className="vl-release">
          <span className="font-semibold text-amethyst">Release ({commit.releaseTitle ?? commit.releaseDate}): </span>
          {commit.releaseDescription}{" "}
          {commit.releaseId ? (
            <Link href={releasePath(commit.releaseId)} className="font-medium text-amethyst underline-offset-4 hover:underline">
              View release notes →
            </Link>
          ) : null}
        </p>
      ) : null}

      <dl className="vl-facts">
        {scope ? (
          <div>
            <dt>Changed</dt>
            <dd>{scope.areas.join(", ")}</dd>
          </div>
        ) : null}
        {scope && playable ? (
          <div>
            <dt>Demo opens</dt>
            <dd>
              {SCOPE_KIND_LABELS[scope.kind]} · {scope.label}
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Committed</dt>
          <dd>
            <time dateTime={commit.commitDate}>{formatChangeDate(commit.commitDate)}</time>
          </dd>
        </div>
        <div>
          <dt>Released</dt>
          <dd>{commit.releaseDate ? <time dateTime={commit.releaseDate}>{formatChangeDate(commit.releaseDate)}</time> : "Internal / intermediate commit"}</dd>
        </div>
      </dl>

      {scope?.limitations?.length ? (
        <div>
          <p className="font-medium text-foreground/85">{playable ? "Not in this demo" : "Why there’s no demo"}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {scope.limitations.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="flex items-start gap-1.5">
        <Info aria-hidden className="mt-0.5 size-3.5 shrink-0 opacity-70" />
        <span>
          {commit.stateReason}
          {commit.unavailableCategory ? ` (${UNAVAILABLE_CATEGORY_LABELS[commit.unavailableCategory]})` : null}
        </span>
      </p>

      <div className="vl-tech">
        <span className="flex max-w-full min-w-0 items-center gap-2">
          <span className="truncate select-all" title={commit.sha}>
            {commit.sha}
          </span>
          <Button type="button" size="xs" variant="outline" className="font-sans" onClick={() => void copySha()} aria-label={`Copy full SHA ${commit.sha}`}>
            {copied ? <Check aria-hidden className="text-emerald-400" /> : <Copy aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </Button>
        </span>
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Database aria-hidden className="size-3 shrink-0" />
          <span className="[overflow-wrap:anywhere]">
            {commit.migrationCount} migrations
            {commit.schemaVersion ? ` · ${commit.schemaVersion}` : ""}
          </span>
        </span>
        {commit.refs.map((ref) => (
          <span key={ref} className="inline-flex items-center gap-1">
            <GitBranch aria-hidden className="size-3" />
            {ref}
          </span>
        ))}
      </div>

      <div className="vl-controls">
        <span className="vl-lamp" data-state={demoUrl ? "online" : "offline"}>
          <span aria-hidden className="vl-bulb" />
          {demoUrl ? "Demo online" : playable ? "Demo offline" : STATE_LABELS[commit.state]}
        </span>
        {playable ? (
          <>
            <span className="vl-storage">{demoStorageLabel(commit.sha)}</span>
            <span className="vl-buttons">
              <Button type="button" size="sm" variant="outline" disabled={!demoUrl || resetting} onClick={() => setConfirming((current) => !current)}>
                <RotateCcw aria-hidden />
                Reset Demo
              </Button>
              {demoUrl ? (
                <Button asChild size="sm" className="vl-launch">
                  <LaunchDemoLink commit={chronoOf(commit)} href={demoUrl} onClick={() => onLeave(commit.shortSha)}>
                    <Play aria-hidden />
                    Launch Demo
                    <ArrowUpRight aria-hidden />
                  </LaunchDemoLink>
                </Button>
              ) : null}
            </span>
          </>
        ) : null}
      </div>

      {confirming ? (
        <div role="alertdialog" aria-label={`Confirm reset for demo ${commit.shortSha}`} className="vl-confirm">
          <span>
            Reset only your demo workspace for <strong>{commit.shortSha}</strong> back to its starting state?
          </span>
          <span className="flex items-center gap-2">
            <Button type="button" size="xs" variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button type="button" size="xs" variant="destructive" disabled={resetting} onClick={() => void resetDemo()}>
              {resetting ? "Resetting…" : "Confirm Reset"}
            </Button>
          </span>
        </div>
      ) : null}
    </div>
  );
}
