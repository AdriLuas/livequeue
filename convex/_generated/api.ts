/* eslint-disable */
/**
 * Placeholder for Convex codegen output.
 *
 * Written by hand on 26 Dec 2026 so the app typechecks before a Convex
 * deployment exists. The first `npx convex dev` run regenerates this file —
 * do not edit it after that.
 */
import { anyApi } from "convex/server";
import type { ApiFromModules } from "convex/server";
import type * as queues from "../queues";

export const api = anyApi as unknown as ApiFromModules<{
  queues: typeof queues;
}>;
export const internal = anyApi as unknown as ApiFromModules<{
  queues: typeof queues;
}>;
