import type { DirEntry, PageMeta, TreeNode } from "./fs/types";

/**
 * Options for creating a Notion filesystem client.
 *
 * @public
 * @example
 * ```ts
 * const options: ClientOptions = { token: "ntn_abc123..." };
 * const client = createClient(options);
 * ```
 */
export interface ClientOptions {
  /** Notion API integration token (starts with `ntn_` or `secret_`). */
  readonly token: string;
}

/**
 * Promise-based filesystem client for reading, writing, and managing Notion pages.
 *
 * All methods accept Notion page IDs (UUID strings, with or without dashes) and
 * return plain `Promise` values — no Effect dependency is required for consumers.
 *
 * Errors are thrown as typed `Error` subclasses ({@link FileNotFoundError},
 * {@link FileReadError}, {@link FileWriteError}) with caller-site stack traces.
 *
 * @example
 * ```ts
 * import { createClient } from "notion2docs";
 *
 * const client = createClient({ token: process.env.NOTION_TOKEN! });
 *
 * const markdown = await client.read("page-id");
 * await client.write("page-id", "# Updated\n\nNew content.");
 * const entries = await client.readdir("parent-id");
 * ```
 *
 * @public
 */
export interface NotionFsClient {
  /**
   * Read a page's content as a markdown string.
   *
   * @param pageId - The Notion page ID to read.
   * @returns The page content as markdown.
   *
   * @example
   * ```ts
   * const md = await client.read("abc123");
   * console.log(md); // "# My Page\n\nHello world."
   * ```
   */
  readonly read: (pageId: string) => Promise<string>;

  /**
   * Replace the entire content of a page with new markdown.
   *
   * Any existing content is fully replaced. For adding content without
   * removing existing text, use {@link append} instead.
   *
   * @param pageId - The Notion page ID to write to.
   * @param markdown - The new markdown content.
   *
   * @example
   * ```ts
   * await client.write("abc123", "# New Title\n\nReplaced content.");
   * ```
   */
  readonly write: (pageId: string, markdown: string) => Promise<void>;

  /**
   * Append markdown to the end of a page without removing existing content.
   *
   * @param pageId - The Notion page ID to append to.
   * @param markdown - The markdown content to append.
   *
   * @example
   * ```ts
   * await client.append("abc123", "\n\n## New Section\n\nAppended text.");
   * ```
   */
  readonly append: (pageId: string, markdown: string) => Promise<void>;

  /**
   * List child pages and databases under a parent page.
   *
   * @param pageId - The Notion page ID to list children of.
   * @returns An array of directory entries (child pages and databases).
   *
   * @example
   * ```ts
   * const entries = await client.readdir("parent-id");
   * for (const entry of entries) {
   *   console.log(`${entry.type}: ${entry.title} (${entry.id})`);
   * }
   * ```
   */
  readonly readdir: (pageId: string) => Promise<Array<DirEntry>>;

  /**
   * Create a new child page under the given parent.
   *
   * @param parentId - The parent page ID.
   * @param title - The title for the new child page.
   * @returns The ID of the newly created page.
   *
   * @example
   * ```ts
   * const newPageId = await client.mkdir("parent-id", "My New Page");
   * await client.write(newPageId, "# Hello\n\nContent for the new page.");
   * ```
   */
  readonly mkdir: (parentId: string, title: string) => Promise<string>;

  /**
   * Archive (soft-delete) a page.
   *
   * The page can be restored from Notion's trash. For permanent
   * deletion, use {@link remove} instead.
   *
   * @param pageId - The Notion page ID to archive.
   *
   * @example
   * ```ts
   * await client.trash("page-to-archive");
   * ```
   */
  readonly trash: (pageId: string) => Promise<void>;

  /**
   * Permanently delete a page or block.
   *
   * This action is irreversible. For soft-deletion, use {@link trash} instead.
   *
   * @param pageId - The Notion page or block ID to delete.
   *
   * @example
   * ```ts
   * await client.remove("page-to-delete");
   * ```
   */
  readonly remove: (pageId: string) => Promise<void>;

  /**
   * Move a page to a new parent page.
   *
   * @param pageId - The page ID to move.
   * @param destId - The destination parent page ID.
   *
   * @example
   * ```ts
   * await client.move("page-id", "new-parent-id");
   * ```
   */
  readonly move: (pageId: string, destId: string) => Promise<void>;

  /**
   * Retrieve metadata about a page.
   *
   * @param pageId - The Notion page ID to inspect.
   * @returns Page metadata including title, timestamps, and URL.
   *
   * @example
   * ```ts
   * const meta = await client.stat("page-id");
   * console.log(`${meta.title} — last edited ${meta.lastEditedTime}`);
   * ```
   */
  readonly stat: (pageId: string) => Promise<PageMeta>;

  /**
   * Recursively walk a page tree, returning a nested structure of all descendants.
   *
   * @param rootId - The root page ID to start walking from.
   * @returns A tree node representing the page hierarchy.
   *
   * @example
   * ```ts
   * const tree = await client.walk("root-id");
   * function printTree(node: TreeNode, indent = 0) {
   *   console.log(`${"  ".repeat(indent)}${node.title}`);
   *   for (const child of node.children) printTree(child, indent + 1);
   * }
   * printTree(tree);
   * ```
   */
  readonly walk: (rootId: string) => Promise<TreeNode>;
}
