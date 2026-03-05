import type { GetBlockResponse, GetPageResponse } from "@notionhq/client";
import { APIErrorCode, APIResponseError, Client, LogLevel } from "@notionhq/client";
import { Context, Effect, Layer } from "effect";
import {
  NotionAPIError,
  NotionNotFoundError,
  NotionRateLimitedError,
  NotionUnauthorizedError,
  NotionValidationError,
} from "./errors";
import type { NotionApiClientShape, NotionError, PageMarkdownResponse } from "./types";

export type { NotionApiClientShape } from "./types";

/**
 * Map an unknown error to a typed {@link NotionError}.
 *
 * @public
 * @param error - The raw error thrown by the Notion SDK.
 * @returns A typed `NotionError`.
 *
 * @example
 * ```ts
 * import { mapNotionError } from "notion2docs/effect";
 *
 * try {
 *   await notionClient.pages.retrieve({ page_id: "bad-id" });
 * } catch (err) {
 *   const typed = mapNotionError(err);
 *   // typed._tag === "NotionNotFoundError"
 * }
 * ```
 */
export function mapNotionError(error: unknown): NotionError {
  if (APIResponseError.isAPIResponseError(error)) {
    const msg = error.message;
    switch (error.code) {
      case APIErrorCode.ObjectNotFound:
        return new NotionNotFoundError({ resourceId: "unknown", message: msg });
      case APIErrorCode.Unauthorized:
      case APIErrorCode.RestrictedResource:
        return new NotionUnauthorizedError({ message: msg });
      case APIErrorCode.RateLimited:
        return new NotionRateLimitedError({ retryAfterMs: 1000, message: msg });
      case APIErrorCode.ValidationError:
      case APIErrorCode.InvalidRequest:
      case APIErrorCode.InvalidJSON:
      case APIErrorCode.InvalidRequestURL:
        return new NotionValidationError({ message: msg });
      default:
        return new NotionAPIError({
          code: error.code,
          status: error.status,
          message: msg,
        });
    }
  }
  return new NotionAPIError({
    code: "unknown",
    status: 0,
    message: error instanceof Error ? error.message : String(error),
  });
}

const wrapNotionCall = <A>(f: () => Promise<A>): Effect.Effect<A, NotionError> =>
  Effect.tryPromise({ try: f, catch: mapNotionError });

/**
 * Effect service tag for the Notion API client.
 *
 * Use {@link NotionApiClient.make} to create a production layer from an API token,
 * or provide a mock via `Layer.succeed(NotionApiClient, shape)` in tests.
 *
 * @example
 * ```ts
 * import { Effect, Layer } from "effect";
 * import { NotionApiClient, NotionFs } from "notion2docs/effect";
 *
 * // Production layer
 * const ApiLive = NotionApiClient.make("ntn_abc123...");
 * const FsLive = NotionFs.Default.pipe(Layer.provide(ApiLive));
 *
 * const program = NotionFs.read("page-id").pipe(Effect.provide(FsLive));
 * ```
 *
 * @public
 */
export class NotionApiClient extends Context.Tag("NotionApiClient")<
  NotionApiClient,
  NotionApiClientShape
>() {
  /**
   * Create a production Notion API client layer from an integration token.
   *
   * @public
   * @param token - The Notion API integration token.
   * @returns A `Layer` providing the `NotionApiClient` service.
   *
   * @example
   * ```ts
   * const layer = NotionApiClient.make("ntn_abc123...");
   * ```
   */
  static make(token: string): Layer.Layer<NotionApiClient> {
    const client = new Client({ auth: token, logLevel: LogLevel.ERROR });

    const retrievePage: NotionApiClientShape["retrievePage"] = (pageId) =>
      wrapNotionCall(() => client.pages.retrieve({ page_id: pageId }));

    const retrievePageMarkdown: NotionApiClientShape["retrievePageMarkdown"] = (pageId) =>
      wrapNotionCall(
        () => client.pages.retrieveMarkdown({ page_id: pageId }) as Promise<PageMarkdownResponse>,
      );

    const updatePageMarkdown: NotionApiClientShape["updatePageMarkdown"] = (pageId, params) =>
      wrapNotionCall(
        () =>
          client.pages.updateMarkdown({
            page_id: pageId,
            ...params,
          }) as Promise<PageMarkdownResponse>,
      );

    const createPage: NotionApiClientShape["createPage"] = (params) =>
      wrapNotionCall(() => client.pages.create(params)) as Effect.Effect<
        GetPageResponse,
        NotionError
      >;

    const movePage: NotionApiClientShape["movePage"] = (pageId, params) =>
      wrapNotionCall(() => client.pages.move({ ...params, page_id: pageId }));

    const listBlockChildren: NotionApiClientShape["listBlockChildren"] = (blockId, startCursor?) =>
      wrapNotionCall(() =>
        client.blocks.children.list({
          block_id: blockId,
          start_cursor: startCursor,
          page_size: 100,
        }),
      );

    const listAllBlockChildren: NotionApiClientShape["listAllBlockChildren"] = (blockId) =>
      Effect.gen(function* () {
        const results: Array<GetBlockResponse> = [];
        let cursor: string | undefined;
        let hasMore = true;
        while (hasMore) {
          const response = yield* listBlockChildren(blockId, cursor);
          results.push(...(response.results as Array<GetBlockResponse>));
          hasMore = response.has_more;
          cursor = response.next_cursor ?? undefined;
        }
        return results;
      });

    const appendBlockChildren: NotionApiClientShape["appendBlockChildren"] = (blockId, children) =>
      wrapNotionCall(() =>
        client.blocks.children.append({
          block_id: blockId,
          children,
        }),
      );

    const updateBlock: NotionApiClientShape["updateBlock"] = (blockId, params) =>
      wrapNotionCall(() => client.blocks.update({ ...params, block_id: blockId }));

    const deleteBlock: NotionApiClientShape["deleteBlock"] = (blockId) =>
      wrapNotionCall(() => client.blocks.delete({ block_id: blockId }));

    const archiveBlock: NotionApiClientShape["archiveBlock"] = (blockId) =>
      wrapNotionCall(() => client.blocks.update({ block_id: blockId, archived: true }));

    const archivePage: NotionApiClientShape["archivePage"] = (pageId) =>
      wrapNotionCall(() => client.pages.update({ page_id: pageId, archived: true }));

    return Layer.succeed(NotionApiClient, {
      retrievePage,
      retrievePageMarkdown,
      updatePageMarkdown,
      createPage,
      movePage,
      listBlockChildren,
      listAllBlockChildren,
      appendBlockChildren,
      updateBlock,
      deleteBlock,
      archiveBlock,
      archivePage,
    });
  }
}
