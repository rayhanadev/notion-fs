import { Effect } from "effect";
import { NotionApiClient } from "../api";
import type { NotionError } from "../api/types";
import { FileNotFoundError, FileReadError, FileWriteError } from "./errors";
import type { DirEntry, FsError, PageMeta, TreeNode } from "./types";

export type { DirEntry, FsError, PageMeta, TreeNode } from "./types";
export { FileNotFoundError, FileReadError, FileWriteError } from "./errors";

// ─── Error mapping ────────────────────────────────────────────────────────

const safePageId = (pageId: string): string => (pageId.length > 0 ? pageId : "(missing)");

const toReadError = (pageId: string, error: NotionError): FileNotFoundError | FileReadError => {
  const id = safePageId(pageId);
  if (error._tag === "NotionNotFoundError") {
    return new FileNotFoundError({ pageId: id, message: error.message });
  }
  return new FileReadError({ pageId: id, message: error.message });
};

const toWriteError = (pageId: string, error: NotionError): FileNotFoundError | FileWriteError => {
  const id = safePageId(pageId);
  if (error._tag === "NotionNotFoundError") {
    return new FileNotFoundError({ pageId: id, message: error.message });
  }
  return new FileWriteError({ pageId: id, message: error.message });
};

// ─── Service ───────────────────────────────────────────────────────────────

/**
 * Effect service providing filesystem-like operations on Notion pages.
 *
 * Requires a {@link NotionApiClient} in the environment. Use `NotionFs.Default`
 * to get a layer, providing it with an API client layer.
 *
 * All methods surface errors as typed {@link FsError} discriminated unions
 * (`FileNotFoundError`, `FileReadError`, `FileWriteError`).
 *
 * @example
 * ```ts
 * import { Effect, Layer } from "effect";
 * import { NotionApiClient, NotionFs } from "notion2docs/effect";
 *
 * const FsLive = NotionFs.Default.pipe(
 *   Layer.provide(NotionApiClient.make("ntn_abc123...")),
 * );
 *
 * const program = Effect.gen(function* () {
 *   const markdown = yield* NotionFs.read("page-id");
 *   yield* NotionFs.write("page-id", "# Updated\n\nNew content.");
 *   const entries = yield* NotionFs.readdir("page-id");
 *   return entries;
 * });
 *
 * Effect.runPromise(program.pipe(Effect.provide(FsLive)));
 * ```
 *
 * @public
 */
export class NotionFs extends Effect.Service<NotionFs>()("NotionFs", {
  accessors: true,
  effect: Effect.gen(function* () {
    const api = yield* NotionApiClient;

    // ── Helpers ──────────────────────────────────────────────────────────

    const extractPageTitle = (page: Record<string, unknown>): string => {
      const props = page.properties as Record<string, unknown> | undefined;
      if (!props) return "Untitled";
      const titleProp = props.title ?? props.Title ?? props.Name;
      if (!titleProp) return "Untitled";
      const tp = titleProp as { title?: Array<{ plain_text: string }> };
      if (!tp.title?.length) return "Untitled";
      return tp.title.map((t) => t.plain_text).join("");
    };

    // ── Public methods ──────────────────────────────────────────────────

    /**
     * Read a page's full content as a markdown string.
     *
     * @param pageId - The Notion page ID to read.
     * @returns The page body as markdown.
     */
    const read = (pageId: string): Effect.Effect<string, FileNotFoundError | FileReadError> =>
      api.retrievePageMarkdown(pageId).pipe(
        Effect.mapError((e) => toReadError(pageId, e)),
        Effect.map((response) => response.markdown),
      );

    /**
     * Replace the entire content of a page with new markdown.
     *
     * @param pageId - The Notion page ID to write to.
     * @param markdown - The new markdown content.
     */
    const write = (
      pageId: string,
      markdown: string,
    ): Effect.Effect<void, FileNotFoundError | FileWriteError> =>
      Effect.gen(function* () {
        const response = yield* api.retrievePageMarkdown(pageId);
        if (response.markdown.trim().length === 0) {
          // Empty page: insert content directly
          yield* api.updatePageMarkdown(pageId, {
            type: "insert_content",
            insert_content: { content: markdown },
          });
        } else {
          // Non-empty page: replace all existing content
          yield* api.updatePageMarkdown(pageId, {
            type: "replace_content_range",
            replace_content_range: {
              content: markdown,
              content_range: response.markdown,
              allow_deleting_content: true,
            },
          });
        }
      }).pipe(
        Effect.mapError((e) => toWriteError(pageId, e)),
        Effect.asVoid,
      );

    /**
     * Append markdown to the end of a page without removing existing content.
     *
     * @param pageId - The Notion page ID to append to.
     * @param markdown - The markdown content to append.
     */
    const append = (
      pageId: string,
      markdown: string,
    ): Effect.Effect<void, FileNotFoundError | FileWriteError> =>
      Effect.gen(function* () {
        const response = yield* api.retrievePageMarkdown(pageId);

        if (response.markdown.trim().length === 0) {
          // Empty page: insert content directly
          yield* api.updatePageMarkdown(pageId, {
            type: "insert_content",
            insert_content: { content: markdown },
          });
          return;
        }

        // Non-empty page: try insert_content with progressive retry
        const lines = response.markdown.split("\n");
        let inserted = false;

        for (let tailSize = 1; tailSize <= lines.length && !inserted; tailSize++) {
          const after = lines.slice(-tailSize).join("\n");
          const result = yield* api
            .updatePageMarkdown(pageId, {
              type: "insert_content",
              insert_content: { content: markdown, after },
            })
            .pipe(Effect.either);

          if (result._tag === "Right") {
            inserted = true;
          } else {
            const err = result.left;
            if (
              err._tag !== "NotionValidationError" ||
              !err.message.includes("Multiple occurrences")
            ) {
              // Not an ambiguity error — rethrow
              yield* Effect.fail(err);
            }
            // Ambiguity error — try with more trailing lines
          }
        }

        if (!inserted) {
          // Fallback: full replace with concatenated content
          yield* api.updatePageMarkdown(pageId, {
            type: "replace_content_range",
            replace_content_range: {
              content: `${response.markdown}\n${markdown}`,
              content_range: response.markdown,
              allow_deleting_content: true,
            },
          });
        }
      }).pipe(
        Effect.mapError((e) => toWriteError(pageId, e)),
        Effect.asVoid,
      );

    /**
     * List child pages and databases under a parent page.
     *
     * @param pageId - The parent page ID to list children of.
     * @returns An array of {@link DirEntry} objects.
     */
    const readdir = (
      pageId: string,
    ): Effect.Effect<Array<DirEntry>, FileNotFoundError | FileReadError> =>
      api.listAllBlockChildren(pageId).pipe(
        Effect.mapError((e) => toReadError(pageId, e)),
        Effect.map((blocks) =>
          blocks.flatMap((block): Array<DirEntry> => {
            const b = block as unknown as { id: string; type: string; [key: string]: unknown };
            if (b.type === "child_page") {
              const cp = b.child_page as { title: string };
              return [{ id: b.id, title: cp.title, type: "page" }];
            }
            if (b.type === "child_database") {
              const cd = b.child_database as { title: string };
              return [{ id: b.id, title: cd.title, type: "database" }];
            }
            return [];
          }),
        ),
      );

    /**
     * Create a new child page under the given parent.
     *
     * @param parentId - The parent page ID.
     * @param title - The title for the new child page.
     * @returns The ID of the newly created page.
     */
    const mkdir = (
      parentId: string,
      title: string,
    ): Effect.Effect<string, FileNotFoundError | FileWriteError> =>
      api
        .createPage({
          parent: { type: "page_id", page_id: parentId },
          properties: {
            title: [{ type: "text", text: { content: title } }],
          },
          // Seed with an empty paragraph so the markdown API can operate on the page
          children: [{ type: "paragraph", paragraph: { rich_text: [] } }],
        } as never)
        .pipe(
          Effect.mapError((e) => toWriteError(parentId, e)),
          Effect.map((page) => (page as { id: string }).id),
        );

    /**
     * Archive (soft-delete) a page.
     *
     * @param pageId - The Notion page ID to archive.
     */
    const trash = (pageId: string): Effect.Effect<void, FileNotFoundError | FileWriteError> =>
      api.archivePage(pageId).pipe(
        Effect.mapError((e) => toWriteError(pageId, e)),
        Effect.asVoid,
      );

    /**
     * Permanently delete a block or page.
     *
     * This action is irreversible. For soft-deletion, use {@link trash} instead.
     *
     * @param pageId - The Notion page or block ID to delete.
     */
    const remove = (pageId: string): Effect.Effect<void, FileNotFoundError | FileWriteError> =>
      api.deleteBlock(pageId).pipe(
        Effect.mapError((e) => toWriteError(pageId, e)),
        Effect.asVoid,
      );

    /**
     * Move a page to a new parent page.
     *
     * @param pageId - The page ID to move.
     * @param destId - The destination parent page ID.
     */
    const move = (
      pageId: string,
      destId: string,
    ): Effect.Effect<void, FileNotFoundError | FileWriteError> =>
      api
        .movePage(pageId, {
          parent: { type: "page_id", page_id: destId },
        } as never)
        .pipe(
          Effect.mapError((e) => toWriteError(pageId, e)),
          Effect.asVoid,
        );

    /**
     * Retrieve metadata for a page (title, timestamps, URL, archived status).
     *
     * @param pageId - The Notion page ID to inspect.
     * @returns A {@link PageMeta} object.
     */
    const stat = (pageId: string): Effect.Effect<PageMeta, FileNotFoundError | FileReadError> =>
      api.retrievePage(pageId).pipe(
        Effect.mapError((e) => toReadError(pageId, e)),
        Effect.map((page): PageMeta => {
          const p = page as unknown as Record<string, unknown>;
          return {
            id: p.id as string,
            title: extractPageTitle(p),
            createdTime: p.created_time as string,
            lastEditedTime: p.last_edited_time as string,
            archived: p.archived as boolean,
            url: p.url as string,
          };
        }),
      );

    /**
     * Recursively walk a page tree, returning a nested {@link TreeNode}.
     *
     * @param rootId - The root page ID to start walking from.
     * @returns A tree node representing the full page hierarchy.
     */
    const walk = (rootId: string): Effect.Effect<TreeNode, FsError> =>
      Effect.gen(function* () {
        const [meta, entries] = yield* Effect.all([stat(rootId), readdir(rootId)] as const, {
          concurrency: "unbounded",
        });
        const children = yield* Effect.forEach(
          entries,
          (entry): Effect.Effect<TreeNode, FsError> => {
            if (entry.type === "page") {
              return walk(entry.id);
            }
            return Effect.succeed({ id: entry.id, title: entry.title, children: [] });
          },
          { concurrency: "unbounded" },
        );
        return { id: meta.id, title: meta.title, children };
      });

    return {
      read,
      write,
      append,
      readdir,
      mkdir,
      trash,
      remove,
      move,
      stat,
      walk,
    } as const;
  }),
}) {}
