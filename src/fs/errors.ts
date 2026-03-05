/* eslint-disable @factory/errors-file-organization -- Schema.TaggedError classes are Error classes */
import { Schema } from "effect";

/**
 * Raised when a Notion page cannot be found.
 *
 * @example
 * ```ts
 * import { Effect } from "effect";
 * import { NotionFs } from "notion2docs/effect";
 *
 * NotionFs.read("nonexistent-id").pipe(
 *   Effect.catchTag("FileNotFoundError", (e) =>
 *     Effect.log(`Page ${e.pageId} not found: ${e.message}`),
 *   ),
 * );
 * ```
 *
 * @public
 */
export class FileNotFoundError extends Schema.TaggedError<FileNotFoundError>()(
  "FileNotFoundError",
  {
    /** The Notion page ID that was not found. */
    pageId: Schema.String,
    /** A human-readable description of the error. */
    message: Schema.String,
  },
) {}

/**
 * Raised when reading a Notion page fails for reasons other than "not found".
 *
 * @example
 * ```ts
 * import { Effect } from "effect";
 * import { NotionFs } from "notion2docs/effect";
 *
 * NotionFs.read("page-id").pipe(
 *   Effect.catchTag("FileReadError", (e) =>
 *     Effect.log(`Failed to read ${e.pageId}: ${e.message}`),
 *   ),
 * );
 * ```
 *
 * @public
 */
export class FileReadError extends Schema.TaggedError<FileReadError>()("FileReadError", {
  /** The Notion page ID that failed to read. */
  pageId: Schema.String,
  /** A human-readable description of the error. */
  message: Schema.String,
}) {}

/**
 * Raised when a write operation on a Notion page fails for reasons other than "not found".
 *
 * @example
 * ```ts
 * import { Effect } from "effect";
 * import { NotionFs } from "notion2docs/effect";
 *
 * NotionFs.write("page-id", "# Content").pipe(
 *   Effect.catchTag("FileWriteError", (e) =>
 *     Effect.log(`Failed to write ${e.pageId}: ${e.message}`),
 *   ),
 * );
 * ```
 *
 * @public
 */
export class FileWriteError extends Schema.TaggedError<FileWriteError>()("FileWriteError", {
  /** The Notion page ID that failed to write. */
  pageId: Schema.String,
  /** A human-readable description of the error. */
  message: Schema.String,
}) {}
