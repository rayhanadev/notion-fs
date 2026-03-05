import type { FileNotFoundError, FileReadError, FileWriteError } from "./errors";

/**
 * Union of all filesystem-layer error types.
 *
 * Use discriminated union matching on the `_tag` field to handle specific errors:
 *
 * @example
 * ```ts
 * import { Effect } from "effect";
 * import { NotionFs } from "notion2docs/effect";
 *
 * NotionFs.read("page-id").pipe(
 *   Effect.catchTags({
 *     FileNotFoundError: (e) => Effect.log(`Page ${e.pageId} not found`),
 *     FileReadError: (e) => Effect.log(`Read failed: ${e.message}`),
 *   }),
 * );
 * ```
 *
 * @public
 */
export type FsError = FileNotFoundError | FileReadError | FileWriteError;

/**
 * Metadata for a Notion page, returned by {@link NotionFs.stat}.
 *
 * @example
 * ```ts
 * const meta: PageMeta = await client.stat("page-id");
 * console.log(meta.title);          // "My Page"
 * console.log(meta.lastEditedTime); // "2024-01-15T10:30:00.000Z"
 * console.log(meta.url);            // "https://www.notion.so/My-Page-abc123"
 * ```
 *
 * @public
 */
export interface PageMeta {
  /** The Notion page ID (UUID format). */
  readonly id: string;
  /** The page title, extracted from the title property. Returns `"Untitled"` if absent. */
  readonly title: string;
  /** ISO 8601 timestamp of when the page was created. */
  readonly createdTime: string;
  /** ISO 8601 timestamp of the last edit to the page. */
  readonly lastEditedTime: string;
  /** Whether the page has been archived (soft-deleted). */
  readonly archived: boolean;
  /** The full Notion URL for the page. */
  readonly url: string;
}

/**
 * A directory entry representing a child page or database.
 *
 * Returned by {@link NotionFs.readdir} when listing the children of a page.
 *
 * @example
 * ```ts
 * const entries: DirEntry[] = await client.readdir("parent-id");
 * const pages = entries.filter((e) => e.type === "page");
 * const databases = entries.filter((e) => e.type === "database");
 * ```
 *
 * @public
 */
export interface DirEntry {
  /** The Notion ID of the child page or database. */
  readonly id: string;
  /** The title of the child page or database. */
  readonly title: string;
  /** Whether this entry is a `"page"` or a `"database"`. */
  readonly type: "page" | "database";
}

/**
 * A recursive tree node representing a page and its descendants.
 *
 * Returned by {@link NotionFs.walk}. Child pages are expanded recursively;
 * child databases appear as leaf nodes with an empty `children` array.
 *
 * @example
 * ```ts
 * const tree: TreeNode = await client.walk("root-id");
 * function print(node: TreeNode, depth = 0): void {
 *   console.log(`${"  ".repeat(depth)}${node.title} (${node.id})`);
 *   node.children.forEach((c) => print(c, depth + 1));
 * }
 * print(tree);
 * ```
 *
 * @public
 */
export interface TreeNode {
  /** The Notion page ID. */
  readonly id: string;
  /** The page title. */
  readonly title: string;
  /** Child nodes (pages expanded recursively, databases as leaves). */
  readonly children: Array<TreeNode>;
}
