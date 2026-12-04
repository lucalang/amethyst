declare module "historical/components/layout/app-shell" {
  import type { ReactNode } from "react";
  export function AppShell(props: { children: ReactNode; displayName: string; hasOther: boolean }): ReactNode;
  export function PageContainer(props: { children: ReactNode; className?: string }): ReactNode;
  export function PageHeader(props: { title: string; description?: string }): ReactNode;
}
declare module "historical/components/media/poster-card" {
  import type { ReactNode } from "react";
  import type { LibraryEntry } from "historical/lib/progress/library";
  export function PosterCard(props: { entry: LibraryEntry; priority?: boolean }): ReactNode;
}
declare module "historical/components/ui/button" {
  import type { ComponentProps, ReactNode } from "react";
  export function Button(props: ComponentProps<"button"> & { asChild?: boolean }): ReactNode;
}
declare module "historical/components/media/library-controls" {
  import type { ReactNode } from "react";
  import type { LibrarySearch } from "historical/lib/progress/library";
  export function LibraryControls(props: { search: LibrarySearch; label: string }): ReactNode;
}
declare module "historical/lib/progress/library" {
  export type LibraryEntry = { id: string; kind: "anime" | "game" | "custom"; title: string; coverUrl: string; createdAt: string; lastActivityAt: string; summary: { filesTotal: number; checklistTotal: number; checklistChecked: number }; categoryIds?: string[] };
  export type LibrarySearch = { q: string; status: "all" | "in_progress" | "completed" | "not_started"; sort: "recent" | "title" | "progress" | "added" };
  export const librarySearchSchema: { parse(value: unknown): LibrarySearch };
  export function filterLibrary(entries: LibraryEntry[], search: LibrarySearch): LibraryEntry[];
}
declare module "historical/lib/collections" {
  export type Collection = { slug: "anime" | "games" | "other"; kind: "anime" | "game" | "custom"; label: string; singular: string; newLabel: string; description: string };
  export const COLLECTIONS: Record<Collection["slug"], Collection>;
}
declare module "historical/components/workspace/workspace" {
  import type { ReactNode } from "react";
  import type { Collection } from "historical/lib/collections";
  import type { PreviewDetail, PreviewNode } from "./state";
  export function EntryWorkspace(props: { collection: Collection; entry: { id: string; kind: string; title: string; cover_url: string; banner_url: string | null; created_at: string; updated_at: string; user_id: string }; categories?: unknown[]; categoryIds?: string[]; initialNodes: PreviewNode[]; initialFile: PreviewDetail | null; imageHosts?: string[] }): ReactNode;
}
declare module "historical/preview-library" {
  import type { ReactNode } from "react";
  import type { Collection } from "historical/lib/collections";
  import type { LibraryEntry, LibrarySearch } from "historical/lib/progress/library";
  export default function HistoricalLibrary(props: { library: LibraryEntry[]; visible: LibraryEntry[]; search: LibrarySearch; collection: Collection; slug: string; categories?: unknown[]; categoryCounts?: Record<string, number> }): ReactNode;
}
declare module "historical/lib/slots" {
  export type SlotRule = { symbol: string; count: number; pays: number };
  export type SlotMachine = { id: string; reels: string[][]; paytable: SlotRule[]; bets: number[]; dailyWagerLimit: number; maxSpinsPerMinute: number };
  export type SlotOdds = { combos: number; rows: (SlotRule & { ways: number })[]; hitWays: number; returned: number; topPays: number };
  export function lineMultiplier(paytable: SlotRule[], symbols: string[]): number;
  export function slotOdds(machine: SlotMachine): SlotOdds;
  export function parseSlotMachine(row: { id: string; reels: unknown; paytable: unknown; bets: number[]; daily_wager_limit: number; max_spins_per_minute: number }): SlotMachine | null;
}
declare module "historical/components/arcade/slots/coin-slots" {
  import type { ReactNode } from "react";
  import type { SlotMachine, SlotOdds } from "historical/lib/slots";
  export function CoinSlots(props: {
    machine: SlotMachine;
    odds: SlotOdds;
    status: { balance: number; wagered?: number; room?: number; wagerFreesAt?: string | null };
    history: { id: string; bet: number; symbols: string[]; payout: number; createdAt: string }[];
  }): ReactNode;
}
declare module "historical/components/vault/secret-vault" {
  import type { ReactNode } from "react";
  export function SecretVault(props: {
    finds: { redeemedAt: string; coins: number; items: string[] }[];
    profile?: { name: string | null; avatarUrl: string | null };
    samples?: { portrait: null; square: null };
  }): ReactNode;
}
declare module "historical/lib/secret-codes" {
  /** 9e07dd9 */
  export const normalizeCode: ((input: string) => string | null) | undefined;
  /** a4b36ec onwards */
  export const typedCodeHashes: ((input: string) => unknown) | undefined;
  export const CODE_RULES: string | undefined;
}
declare module "historical/focus-routes" {
  import type { ComponentType, ReactNode } from "react";
  /** One route of a focused demo, generated by scripts/build-launch-preview.ts from the spec. */
  export type FocusModuleRoute = {
    path: string;
    label: string;
    kind: "game" | "page" | "component";
    game?: string;
    props?: Readonly<Record<string, unknown>>;
    Component: ComponentType<Record<string, unknown>>;
  };
  export const ROUTES: readonly FocusModuleRoute[];
  export const ArcadeProvider: ComponentType<{ children: ReactNode }> | null;
}
declare module "historical/app-manifest" {
  import type { ComponentType } from "react";
  /** One App Router page of a whole-app demo, generated by scripts/build-launch-preview.ts. */
  export type AppPage = {
    pattern: string;
    page: ComponentType<Record<string, unknown>>;
    layouts: ComponentType<Record<string, unknown>>[];
    notFound: ComponentType | null;
  };
  type Handler = (request: Request, context: { params: Promise<Record<string, unknown>> }) => Promise<Response | undefined> | Response | undefined;
  export const PAGES: readonly AppPage[];
  export const API_ROUTES: readonly { pattern: string; module: Record<string, Handler | unknown> & Partial<Record<string, Handler>> }[];
  export const ROOT_NOT_FOUND: ComponentType | null;
  export const MIGRATIONS: readonly string[];
}
declare module "*.sql" {
  const sql: string;
  export default sql;
}
declare const __PREVIEW_SHA__: string;
/** Route patterns a focused demo serves; null for the workspace previews. */
declare const __PREVIEW_ROUTES__: readonly string[] | null;
/** Whole-app demos of admin-tool versions seed the demo visitor as an admin. */
declare const __PREVIEW_ADMIN__: boolean;
declare const __PREVIEW_SCOPE__: { label: string; limitations: readonly string[] };
declare const __PREVIEW_DEFAULT_PATH__: string;
declare const __PREVIEW_LEGACY__: boolean;