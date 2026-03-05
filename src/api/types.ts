import type {
  AppendBlockChildrenResponse,
  BlockObjectRequest,
  CreatePageParameters,
  GetBlockResponse,
  GetPageResponse,
  ListBlockChildrenResponse,
  MovePageParameters,
  UpdateBlockParameters,
} from "@notionhq/client";
import type { Effect } from "effect";
import type {
  NotionAPIError,
  NotionNotFoundError,
  NotionRateLimitedError,
  NotionUnauthorizedError,
  NotionValidationError,
} from "./errors";

/**
 * Union of all Notion API error types.
 *
 * Use discriminated union matching on the `_tag` field to handle specific errors:
 * - `"NotionNotFoundError"` — resource not found (404)
 * - `"NotionUnauthorizedError"` — insufficient permissions (401/403)
 * - `"NotionRateLimitedError"` — rate limited (429)
 * - `"NotionValidationError"` — invalid request (400)
 * - `"NotionAPIError"` — all other API errors
 *
 * @example
 * ```ts
 * import { Effect } from "effect";
 *
 * effect.pipe(
 *   Effect.catchTags({
 *     NotionNotFoundError: (e) => Effect.log(`Not found: ${e.resourceId}`),
 *     NotionRateLimitedError: (e) => Effect.sleep(e.retryAfterMs),
 *   }),
 * );
 * ```
 *
 * @public
 */
export type NotionError =
  | NotionNotFoundError
  | NotionUnauthorizedError
  | NotionRateLimitedError
  | NotionValidationError
  | NotionAPIError;

/**
 * Response from the Notion markdown API (`GET /v1/pages/:page_id/markdown`).
 *
 * @internal Used by the FS layer; not re-exported from public entry points.
 *
 * @example
 * ```ts
 * const response: PageMarkdownResponse = {
 *   object: "page_markdown",
 *   id: "abc-123",
 *   markdown: "# My Page\n\nContent here.",
 *   truncated: false,
 *   unknown_block_ids: [],
 * };
 * ```
 */
export interface PageMarkdownResponse {
  /** Always `"page_markdown"`. */
  readonly object: "page_markdown";
  /** The Notion page ID. */
  readonly id: string;
  /** The page content as markdown. */
  readonly markdown: string;
  /** Whether the response was truncated due to size limits. */
  readonly truncated: boolean;
  /** IDs of blocks that could not be converted to markdown. */
  readonly unknown_block_ids: Array<string>;
}

/**
 * Parameters for `PATCH /v1/pages/:page_id/markdown`.
 *
 * @internal Used by the FS layer; not re-exported from public entry points.
 *
 * Two modes are supported:
 * - **`insert_content`** — Append new content, optionally after a specific anchor string.
 * - **`replace_content_range`** — Replace a range of existing content with new content.
 *
 * @example
 * ```ts
 * // Insert content at the end
 * const insert: UpdatePageMarkdownParams = {
 *   type: "insert_content",
 *   insert_content: { content: "## New Section\n\nNew text." },
 * };
 *
 * // Replace all content
 * const replace: UpdatePageMarkdownParams = {
 *   type: "replace_content_range",
 *   replace_content_range: {
 *     content: "# Replacement\n\nNew content.",
 *     content_range: existingMarkdown,
 *     allow_deleting_content: true,
 *   },
 * };
 * ```
 */
export type UpdatePageMarkdownParams =
  | {
      readonly type: "insert_content";
      readonly insert_content: {
        /** The markdown content to insert. */
        readonly content: string;
        /** Optional anchor string — content is inserted after this match. */
        readonly after?: string;
      };
    }
  | {
      readonly type: "replace_content_range";
      readonly replace_content_range: {
        /** The new markdown content to replace the range with. */
        readonly content: string;
        /** The existing content to match and replace. */
        readonly content_range: string;
        /** Whether the operation is allowed to delete content (required for shrinking). */
        readonly allow_deleting_content?: boolean;
      };
    };

/**
 * Shape of the Notion API client service.
 *
 * This interface defines all Notion API operations used by the filesystem layer.
 * It is implemented by {@link NotionApiClient.make} for production use and can
 * be stubbed in tests via `Layer.succeed(NotionApiClient, mockShape)`.
 *
 * @example
 * ```ts
 * import { Layer } from "effect";
 * import { NotionApiClient } from "notion2docs/effect";
 *
 * // Production
 * const live = NotionApiClient.make("ntn_abc123...");
 *
 * // Test mock
 * const mock = Layer.succeed(NotionApiClient, {
 *   retrievePage: (id) => Effect.succeed({ id } as never),
 *   // ... other methods
 * });
 * ```
 *
 * @public
 */
export interface NotionApiClientShape {
  /**
   * Retrieve a page object by ID.
   * @param pageId - The Notion page ID.
   * @returns The full page object from the Notion API.
   */
  readonly retrievePage: (pageId: string) => Effect.Effect<GetPageResponse, NotionError>;

  /**
   * Retrieve a page's content as markdown.
   * @param pageId - The Notion page ID.
   * @returns The page markdown response including content and metadata.
   */
  readonly retrievePageMarkdown: (
    pageId: string,
  ) => Effect.Effect<PageMarkdownResponse, NotionError>;

  /**
   * Update a page's markdown content (insert or replace).
   * @param pageId - The Notion page ID.
   * @param params - Insert or replace parameters.
   * @returns The updated page markdown response.
   */
  readonly updatePageMarkdown: (
    pageId: string,
    params: UpdatePageMarkdownParams,
  ) => Effect.Effect<PageMarkdownResponse, NotionError>;

  /**
   * Create a new page.
   * @param params - Page creation parameters (parent, properties, children).
   * @returns The created page object.
   */
  readonly createPage: (
    params: CreatePageParameters,
  ) => Effect.Effect<GetPageResponse, NotionError>;

  /**
   * Move a page to a new parent.
   * @param pageId - The page ID to move.
   * @param params - Move parameters specifying the new parent.
   * @returns The API response.
   */
  readonly movePage: (
    pageId: string,
    params: Omit<MovePageParameters, "page_id">,
  ) => Effect.Effect<unknown, NotionError>;

  /**
   * List one page of block children (max 100 per page).
   * @param blockId - The parent block/page ID.
   * @param startCursor - Optional pagination cursor.
   * @returns A paginated list of child blocks.
   */
  readonly listBlockChildren: (
    blockId: string,
    startCursor?: string,
  ) => Effect.Effect<ListBlockChildrenResponse, NotionError>;

  /**
   * List all block children, automatically paginating through all results.
   * @param blockId - The parent block/page ID.
   * @returns All child blocks as a flat array.
   */
  readonly listAllBlockChildren: (
    blockId: string,
  ) => Effect.Effect<Array<GetBlockResponse>, NotionError>;

  /**
   * Append child blocks to a parent block or page.
   * @param blockId - The parent block/page ID.
   * @param children - The block objects to append.
   * @returns The API response with the appended blocks.
   */
  readonly appendBlockChildren: (
    blockId: string,
    children: Array<BlockObjectRequest>,
  ) => Effect.Effect<AppendBlockChildrenResponse, NotionError>;

  /**
   * Update a block's properties.
   * @param blockId - The block ID to update.
   * @param params - The update parameters.
   * @returns The updated block object.
   */
  readonly updateBlock: (
    blockId: string,
    params: Omit<UpdateBlockParameters, "block_id">,
  ) => Effect.Effect<GetBlockResponse, NotionError>;

  /**
   * Permanently delete a block.
   * @param blockId - The block ID to delete.
   * @returns The deleted block object.
   */
  readonly deleteBlock: (blockId: string) => Effect.Effect<GetBlockResponse, NotionError>;

  /**
   * Archive a block (soft-delete via the blocks endpoint).
   * @param blockId - The block ID to archive.
   * @returns The archived block object.
   */
  readonly archiveBlock: (blockId: string) => Effect.Effect<GetBlockResponse, NotionError>;

  /**
   * Archive (soft-delete) a page.
   * @param pageId - The page ID to archive.
   * @returns The archived page object.
   */
  readonly archivePage: (pageId: string) => Effect.Effect<GetPageResponse, NotionError>;
}
