import { describe, expect, it } from "bun:test";
import { Effect, Layer } from "effect";
import { NotionApiClient } from "./api";
import type { NotionApiClientShape } from "./api/types";
import { NotionNotFoundError } from "./api/errors";
import { NotionFs } from "./fs";
import { buildClient, createClient } from "./client";

const notFound = new NotionNotFoundError({ resourceId: "x", message: "Not found" });

const successShape: NotionApiClientShape = {
  retrievePage: () => Effect.succeed({ id: "p1" } as never),
  retrievePageMarkdown: () =>
    Effect.succeed({
      object: "page_markdown" as const,
      id: "p1",
      markdown: "# Hello",
      truncated: false,
      unknown_block_ids: [],
    } as never),
  updatePageMarkdown: () =>
    Effect.succeed({
      object: "page_markdown" as const,
      id: "p1",
      markdown: "# Updated",
      truncated: false,
      unknown_block_ids: [],
    } as never),
  createPage: () => Effect.succeed({ id: "new-page" } as never),
  movePage: () => Effect.succeed({} as never),
  listBlockChildren: () =>
    Effect.succeed({ results: [], has_more: false, next_cursor: null } as never),
  listAllBlockChildren: () => Effect.succeed([] as never),
  appendBlockChildren: () => Effect.succeed({ results: [] } as never),
  updateBlock: () => Effect.succeed({ id: "b1" } as never),
  deleteBlock: () => Effect.succeed({ id: "b1" } as never),
  archiveBlock: () => Effect.succeed({ id: "b1" } as never),
  archivePage: () => Effect.succeed({ id: "p1" } as never),
};

const failShape: NotionApiClientShape = Object.fromEntries(
  Object.keys(successShape).map((k) => [k, () => Effect.fail(notFound)]),
) as unknown as NotionApiClientShape;

function makeClient(shape: NotionApiClientShape): ReturnType<typeof buildClient> {
  const fsLayer = NotionFs.Default.pipe(Layer.provide(Layer.succeed(NotionApiClient, shape)));
  return buildClient(fsLayer);
}

describe("buildClient", () => {
  it("rejects with error and caller stack trace on failure", async () => {
    const client = makeClient(failShape);
    try {
      await client.read("missing");
      expect(true).toBe(false);
    } catch (err) {
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toContain("Not found");
      expect((err as Error).stack).toBeDefined();
    }
  });

  it("read returns markdown string", async () => {
    const client = makeClient(successShape);
    const result = await client.read("p1");
    expect(result).toBe("# Hello");
  });

  it("write resolves without error", async () => {
    const client = makeClient(successShape);
    await client.write("p1", "new content");
  });

  it("append resolves without error", async () => {
    const client = makeClient(successShape);
    await client.append("p1", "extra");
  });

  it("readdir returns an array", async () => {
    const client = makeClient(successShape);
    const result = await client.readdir("p1");
    expect(Array.isArray(result)).toBe(true);
  });

  it("mkdir returns a page id", async () => {
    const client = makeClient(successShape);
    const result = await client.mkdir("parent", "Child");
    expect(typeof result).toBe("string");
  });

  it("stat returns page metadata", async () => {
    const client = makeClient(successShape);
    const result = await client.stat("p1");
    expect(result.id).toBe("p1");
  });

  it("trash resolves without error", async () => {
    const client = makeClient(successShape);
    await client.trash("p1");
  });

  it("remove resolves without error", async () => {
    const client = makeClient(successShape);
    await client.remove("p1");
  });

  it("move resolves without error", async () => {
    const client = makeClient(successShape);
    await client.move("p1", "dest");
  });

  it("walk returns a tree node", async () => {
    const client = makeClient(successShape);
    const result = await client.walk("p1");
    expect(result.id).toBe("p1");
    expect(Array.isArray(result.children)).toBe(true);
  });
});

describe("createClient", () => {
  it("constructs a client from a token", () => {
    const client = createClient({ token: "test-token" });
    expect(typeof client.read).toBe("function");
    expect(typeof client.write).toBe("function");
    expect(typeof client.walk).toBe("function");
  });
});
