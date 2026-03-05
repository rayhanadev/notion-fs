import { Effect, Layer } from "effect";
import { NotionApiClient } from "../../api";
import type { UpdatePageMarkdownParams } from "../../api/types";

// ─── NotionApiClientTest ────────────────────────────────────────────────────
// A stateful in-memory mock of NotionApiClient for unit testing.
// Uses proper dependency injection via Layer.succeed.

interface MockBlock {
  id: string;
  type: string;
  has_children: boolean;
  [key: string]: unknown;
}

interface MockPage {
  blocks: MockBlock[];
  properties: Record<string, unknown>;
  archived: boolean;
  markdownContent: string;
}

export function makeTestNotionApiClient(): {
  layer: Layer.Layer<NotionApiClient>;
  setupPage: (pageId: string, blocks: MockBlock[], title?: string) => void;
  setupPageMarkdown: (pageId: string, markdown: string, title?: string) => void;
  setForceInsertAmbiguity: (value: boolean) => void;
  setInsertErrorOverride: (error: { _tag: string; message: string } | null) => void;
  deletedBlocks: string[];
  updatedBlocks: Array<{ id: string; params: unknown }>;
  appendedBlocks: Array<{ parentId: string; children: unknown[] }>;
  movedPages: Array<{ pageId: string }>;
  updatePageMarkdownCalls: Array<{ pageId: string; params: UpdatePageMarkdownParams }>;
  pages: Map<string, MockPage>;
} {
  const pages = new Map<string, MockPage>();
  const deletedBlocks: string[] = [];
  const updatedBlocks: Array<{ id: string; params: unknown }> = [];
  const appendedBlocks: Array<{ parentId: string; children: unknown[] }> = [];
  const movedPages: Array<{ pageId: string }> = [];
  const updatePageMarkdownCalls: Array<{ pageId: string; params: UpdatePageMarkdownParams }> = [];
  let forceInsertAmbiguity = false;
  let insertErrorOverride: { _tag: string; message: string } | null = null;

  const setupPage = (pageId: string, blocks: MockBlock[], title = "Test Page"): void => {
    pages.set(pageId, {
      blocks: [...blocks],
      properties: { title: { title: [{ plain_text: title }] } },
      archived: false,
      markdownContent: "",
    });
  };

  const setupPageMarkdown = (pageId: string, markdown: string, title = "Test Page"): void => {
    pages.set(pageId, {
      blocks: [],
      properties: { title: { title: [{ plain_text: title }] } },
      archived: false,
      markdownContent: markdown,
    });
  };

  const layer = Layer.mock(NotionApiClient, {
    retrievePageMarkdown: (pageId) => {
      const page = pages.get(pageId);
      if (!page)
        return Effect.fail({
          _tag: "NotionNotFoundError",
          resourceId: pageId,
          message: "Not found",
        } as never);
      return Effect.succeed({
        object: "page_markdown" as const,
        id: pageId,
        markdown: page.markdownContent,
        truncated: false,
        unknown_block_ids: [],
      } as never);
    },
    updatePageMarkdown: (pageId, params) => {
      const page = pages.get(pageId);
      if (!page)
        return Effect.fail({
          _tag: "NotionNotFoundError",
          resourceId: pageId,
          message: "Not found",
        } as never);

      updatePageMarkdownCalls.push({ pageId, params });

      if (params.type === "replace_content_range") {
        page.markdownContent = params.replace_content_range.content;
      } else if (params.type === "insert_content") {
        const { content, after } = params.insert_content;
        if (after) {
          // Force a specific error for testing error rethrow path
          if (insertErrorOverride) {
            return Effect.fail(insertErrorOverride as never);
          }
          // Force ambiguity for testing fallback path
          if (forceInsertAmbiguity) {
            return Effect.fail({
              _tag: "NotionValidationError",
              message: "Multiple occurrences of the specified content range",
            } as never);
          }
          // Check for multiple occurrences
          const idx = page.markdownContent.indexOf(after);
          const lastIdx = page.markdownContent.lastIndexOf(after);
          if (idx !== lastIdx) {
            return Effect.fail({
              _tag: "NotionValidationError",
              message: "Multiple occurrences of the specified content range",
            } as never);
          }
          if (idx === -1) {
            return Effect.fail({
              _tag: "NotionValidationError",
              message: "Content range not found",
            } as never);
          }
          const insertAt = idx + after.length;
          page.markdownContent =
            page.markdownContent.slice(0, insertAt) +
            "\n" +
            content +
            page.markdownContent.slice(insertAt);
        } else {
          // No `after` — insert at beginning (or set if empty)
          if (page.markdownContent.trim().length === 0) {
            page.markdownContent = content;
          } else {
            page.markdownContent = content + "\n" + page.markdownContent;
          }
        }
      }

      return Effect.succeed({
        object: "page_markdown" as const,
        id: pageId,
        markdown: page.markdownContent,
        truncated: false,
        unknown_block_ids: [],
      } as never);
    },
    retrievePage: (pageId) => {
      const page = pages.get(pageId);
      if (!page)
        return Effect.fail({
          _tag: "NotionNotFoundError",
          resourceId: pageId,
          message: "Not found",
        } as never);
      return Effect.succeed({
        id: pageId,
        properties: page.properties,
        created_time: "2024-01-01T00:00:00.000Z",
        last_edited_time: "2024-01-02T00:00:00.000Z",
        archived: page.archived,
        url: `https://notion.so/${pageId}`,
      } as never);
    },
    createPage: (params) => {
      const newId = `page-${pages.size + 1}`;
      const p = params as unknown as {
        properties: Record<string, unknown>;
      };
      pages.set(newId, {
        blocks: [],
        properties: p.properties,
        archived: false,
        markdownContent: "",
      });
      return Effect.succeed({ id: newId } as never);
    },
    movePage: (pageId) => {
      movedPages.push({ pageId });
      return Effect.succeed({} as never);
    },
    listBlockChildren: (blockId) => {
      const page = pages.get(blockId);
      if (!page)
        return Effect.succeed({
          results: [],
          has_more: false,
          next_cursor: null,
        } as never);
      return Effect.succeed({
        results: page.blocks,
        has_more: false,
        next_cursor: null,
      } as never);
    },
    listAllBlockChildren: (blockId) => {
      const page = pages.get(blockId);
      if (!page) return Effect.succeed([] as never);
      return Effect.succeed(page.blocks as never);
    },
    appendBlockChildren: (blockId, children) => {
      appendedBlocks.push({
        parentId: blockId,
        children: children as unknown[],
      });
      const page = pages.get(blockId);
      if (page) {
        page.blocks.push(...(children as unknown as MockBlock[]));
      }
      return Effect.succeed({ results: children } as never);
    },
    updateBlock: (blockId, params) => {
      updatedBlocks.push({ id: blockId, params });
      return Effect.succeed({ id: blockId } as never);
    },
    deleteBlock: (blockId) => {
      deletedBlocks.push(blockId);
      for (const page of pages.values()) {
        page.blocks = page.blocks.filter((b) => b.id !== blockId);
      }
      return Effect.succeed({ id: blockId } as never);
    },
    archiveBlock: (blockId) => {
      const page = pages.get(blockId);
      if (page) page.archived = true;
      return Effect.succeed({ id: blockId } as never);
    },
    archivePage: (pageId) => {
      const page = pages.get(pageId);
      if (page) page.archived = true;
      return Effect.succeed({ id: pageId } as never);
    },
  });

  const setForceInsertAmbiguity = (value: boolean): void => {
    forceInsertAmbiguity = value;
  };

  const setInsertErrorOverride = (error: { _tag: string; message: string } | null): void => {
    insertErrorOverride = error;
  };

  return {
    layer,
    setupPage,
    setupPageMarkdown,
    setForceInsertAmbiguity,
    setInsertErrorOverride,
    deletedBlocks,
    updatedBlocks,
    appendedBlocks,
    movedPages,
    updatePageMarkdownCalls,
    pages,
  };
}
