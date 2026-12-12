/**
 * Admin Dashboard (/admin-dashboard): the shapes returned by `admin_dashboard_state()` and the override
 * endpoints. Everything here is display data; the database decides roles, validity and outcomes.
 */
import { z } from "zod";
import { OVERRIDE_GAMES, ruleSchema } from "@/lib/overrides";

export const ADMIN_ROLES = ["owner", "admin"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];
export const OVERRIDE_STATUSES = ["gifted", "queued", "consumed", "expired", "cancelled"] as const;
export type OverrideStatus = (typeof OVERRIDE_STATUSES)[number];

const account = z.object({ id: z.string(), name: z.string().nullable(), email: z.string().nullable(), avatarUrl: z.string().nullable() }).nullable();
const role = z.enum(ADMIN_ROLES);
const status = z.enum(OVERRIDE_STATUSES);

/** What one rigged play came to: an item for Lootboxes, coins for the rest. `live`: the round is still open. */
const resultSchema = z.object({
  item: z.string().optional(),
  rarity: z.string().optional(),
  symbols: z.array(z.string()).optional(),
  bet: z.number().optional(),
  payout: z.number().optional(),
  live: z.boolean().optional(),
});

export const overrideSchema = z.object({
  id: z.string(),
  game: z.enum(OVERRIDE_GAMES),
  rule: ruleSchema,
  /** The rarity of the rule's exact item. */
  rarity: z.string().nullable(),
  /** How many plays it covers, and how many are done. */
  plays: z.number().int(),
  used: z.number().int(),
  /** Whether the player is told after their first win, and the admin's own words. */
  gift: z.boolean(),
  note: z.string().nullable(),
  status,
  createdAt: z.string(),
  expiresAt: z.string(),
  resolvedAt: z.string().nullable(),
  /** The account it applies to. */
  playerId: z.string(),
  player: account,
  results: z.array(resultSchema),
});

export const dashboardSchema = z.object({
  me: z.object({ id: z.string(), role, account }),
  admins: z.array(z.object({ id: z.string(), role, grantedAt: z.string(), account, grantedBy: account })),
  cases: z.array(
    z.object({
      id: z.string(),
      available: z.boolean(),
      items: z.array(z.object({ id: z.string(), rarity: z.string(), kind: z.string() })),
    }),
  ),
  machine: z
    .object({
      id: z.string(),
      reels: z.array(z.array(z.string())),
      paytable: z.array(z.object({ symbol: z.string(), count: z.number().int(), pays: z.number().int() })),
    })
    .nullable(),
  overrides: z.array(overrideSchema),
  audit: z.array(
    z.object({
      id: z.number(),
      action: z.string(),
      details: z.record(z.string(), z.unknown()),
      createdAt: z.string(),
      actor: account,
      target: account,
    }),
  ),
});

export type AdminDashboardState = z.infer<typeof dashboardSchema>;
export type DashboardAccount = AdminDashboardState["me"]["account"];
export type Override = z.infer<typeof overrideSchema>;

/** The dashboard's page width (Standard, loading and error states); Flashy sets the same width inside its full-bleed stage. */
export const DASHBOARD_CONTAINER = "mx-auto w-full max-w-6xl px-4 py-7 md:px-6 md:py-10";
