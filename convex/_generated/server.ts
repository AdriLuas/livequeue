/* eslint-disable */
/**
 * Placeholder for Convex codegen output.
 *
 * Written by hand on 26 Dec 2026 so the app typechecks before a Convex
 * deployment exists. The first `npx convex dev` run regenerates this file —
 * do not edit it after that.
 */
import {
  actionGeneric,
  httpActionGeneric,
  internalActionGeneric,
  internalMutationGeneric,
  internalQueryGeneric,
  mutationGeneric,
  queryGeneric,
} from "convex/server";
import type {
  ActionBuilder,
  GenericActionCtx,
  GenericMutationCtx,
  GenericQueryCtx,
  HttpActionBuilder,
  MutationBuilder,
  QueryBuilder,
} from "convex/server";
import type { DataModel } from "./dataModel";

export type QueryCtx = GenericQueryCtx<DataModel>;
export type MutationCtx = GenericMutationCtx<DataModel>;
export type ActionCtx = GenericActionCtx<DataModel>;

export const query = queryGeneric as QueryBuilder<DataModel, "public">;
export const internalQuery = internalQueryGeneric as QueryBuilder<
  DataModel,
  "internal"
>;
export const mutation = mutationGeneric as MutationBuilder<DataModel, "public">;
export const internalMutation = internalMutationGeneric as MutationBuilder<
  DataModel,
  "internal"
>;
export const action = actionGeneric as ActionBuilder<DataModel, "public">;
export const internalAction = internalActionGeneric as ActionBuilder<
  DataModel,
  "internal"
>;
export const httpAction = httpActionGeneric as HttpActionBuilder;

// Typed deployment environment variables (declared in convex/convex.config.ts).
export const env = (
  globalThis as unknown as { process: { env: Record<string, string> } }
).process.env as {
  WORKOS_CLIENT_ID: string;
};
