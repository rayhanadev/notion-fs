/* eslint-disable @factory/errors-file-organization -- Schema.TaggedError classes are Error classes */
import { Schema } from "effect";

/**
 * The requested Notion resource was not found (HTTP 404).
 *
 * @example
 * ```ts
 * Effect.catchTag("NotionNotFoundError", (e) =>
 *   Effect.log(`Resource ${e.resourceId} not found`),
 * );
 * ```
 *
 * @public
 */
export class NotionNotFoundError extends Schema.TaggedError<NotionNotFoundError>()(
  "NotionNotFoundError",
  {
    /** The Notion resource ID that was not found. */
    resourceId: Schema.String,
    /** The error message from the Notion API. */
    message: Schema.String,
  },
) {}

/**
 * The integration token lacks permission to access the resource (HTTP 401/403).
 *
 * @example
 * ```ts
 * Effect.catchTag("NotionUnauthorizedError", (e) =>
 *   Effect.log(`Unauthorized: ${e.message}`),
 * );
 * ```
 *
 * @public
 */
export class NotionUnauthorizedError extends Schema.TaggedError<NotionUnauthorizedError>()(
  "NotionUnauthorizedError",
  {
    /** The error message from the Notion API. */
    message: Schema.String,
  },
) {}

/**
 * The request was rate-limited by the Notion API (HTTP 429).
 *
 * @example
 * ```ts
 * Effect.catchTag("NotionRateLimitedError", (e) =>
 *   Effect.sleep(e.retryAfterMs).pipe(Effect.andThen(retryOperation)),
 * );
 * ```
 *
 * @public
 */
export class NotionRateLimitedError extends Schema.TaggedError<NotionRateLimitedError>()(
  "NotionRateLimitedError",
  {
    /** Suggested delay in milliseconds before retrying. */
    retryAfterMs: Schema.Number,
    /** The error message from the Notion API. */
    message: Schema.String,
  },
) {}

/**
 * The request was rejected due to invalid parameters (HTTP 400).
 *
 * @example
 * ```ts
 * Effect.catchTag("NotionValidationError", (e) =>
 *   Effect.log(`Validation failed: ${e.message}`),
 * );
 * ```
 *
 * @public
 */
export class NotionValidationError extends Schema.TaggedError<NotionValidationError>()(
  "NotionValidationError",
  {
    /** The error message from the Notion API. */
    message: Schema.String,
  },
) {}

/**
 * A catch-all for Notion API errors not covered by more specific error types.
 *
 * @example
 * ```ts
 * Effect.catchTag("NotionAPIError", (e) =>
 *   Effect.log(`API error ${e.code} (${e.status}): ${e.message}`),
 * );
 * ```
 *
 * @public
 */
export class NotionAPIError extends Schema.TaggedError<NotionAPIError>()("NotionAPIError", {
  /** The Notion API error code (e.g. `"internal_server_error"`). */
  code: Schema.String,
  /** The HTTP status code (e.g. `500`). `0` for non-HTTP errors. */
  status: Schema.Number,
  /** The error message from the Notion API. */
  message: Schema.String,
}) {}
