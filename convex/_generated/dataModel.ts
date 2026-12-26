/* eslint-disable */
/**
 * Placeholder for Convex codegen output.
 *
 * Written by hand on 26 Dec 2026 so the app typechecks before a Convex
 * deployment exists. The first `npx convex dev` run regenerates this file —
 * do not edit it after that.
 */
import type {
  DataModelFromSchemaDefinition,
  DocumentByName,
  TableNamesInDataModel,
} from "convex/server";
import type schema from "../schema";

export type DataModel = DataModelFromSchemaDefinition<typeof schema>;
export type TableNames = TableNamesInDataModel<DataModel>;
export type Doc<TableName extends TableNames> = DocumentByName<
  DataModel,
  TableName
>;
export type Id<TableName extends TableNames> = Doc<TableName>["_id"];
