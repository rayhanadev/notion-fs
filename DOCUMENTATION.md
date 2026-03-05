# API Documentation

## Public API (`@rayhanadev/notion-fs`)

### `createClient(options: ClientOptions): NotionFsClient`

Creates a promise-based Notion filesystem client.

```ts
import { createClient } from "@rayhanadev/notion-fs";

const notion = createClient({ token: "ntn_..." });
```

### `ClientOptions`

```ts
interface ClientOptions {
  readonly token: string; // Notion API integration token
}
```

### `NotionFsClient`

All methods accept Notion page IDs (UUID strings, with or without dashes) and return promises. On failure, they throw typed error instances that extend `Error`.

```ts
import type { NotionFsClient } from "@rayhanadev/notion-fs";
```

#### `read(pageId: string): Promise<string>`

Read a page's content as Markdown.

```ts
const md = await notion.read("page-id");
```

#### `write(pageId: string, markdown: string): Promise<void>`

Replace a page's entire content with new Markdown.

```ts
await notion.write("page-id", "# Hello\n\nNew content.");
```

#### `append(pageId: string, markdown: string): Promise<void>`

Append Markdown to the end of a page without removing existing content.

```ts
await notion.append("page-id", "\n## New Section\n\nAppended text.");
```

#### `readdir(pageId: string): Promise<Array<DirEntry>>`

List child pages and databases under a page.

```ts
const entries = await notion.readdir("parent-id");
for (const entry of entries) {
  console.log(`${entry.type}: ${entry.title} (${entry.id})`);
}
```

#### `mkdir(parentId: string, title: string): Promise<string>`

Create a new child page under the given parent. Returns the new page ID.

```ts
const newPageId = await notion.mkdir("parent-id", "New Page");
await notion.write(newPageId, "# Hello");
```

#### `trash(pageId: string): Promise<void>`

Archive (soft-delete) a page. The page can be restored from Notion's trash.

```ts
await notion.trash("page-id");
```

#### `remove(pageId: string): Promise<void>`

Permanently delete a page. This action is irreversible.

```ts
await notion.remove("page-id");
```

#### `move(pageId: string, destId: string): Promise<void>`

Move a page to a new parent page.

```ts
await notion.move("page-id", "new-parent-id");
```

#### `stat(pageId: string): Promise<PageMeta>`

Retrieve metadata for a page.

```ts
const meta = await notion.stat("page-id");
console.log(`${meta.title} — last edited ${meta.lastEditedTime}`);
```

#### `walk(rootId: string): Promise<TreeNode>`

Recursively walk the page tree starting from `rootId`.

```ts
const tree = await notion.walk("root-id");
function print(node, depth = 0) {
  console.log(`${"  ".repeat(depth)}${node.title}`);
  node.children.forEach((c) => print(c, depth + 1));
}
print(tree);
```

---

## Types

### `PageMeta`

Metadata for a Notion page, returned by `stat`.

```ts
interface PageMeta {
  readonly id: string; // Notion page ID
  readonly title: string; // Page title ("Untitled" if absent)
  readonly createdTime: string; // ISO 8601 timestamp
  readonly lastEditedTime: string; // ISO 8601 timestamp
  readonly archived: boolean; // Whether the page is archived
  readonly url: string; // Full Notion URL
}
```

### `DirEntry`

A child page or database entry, returned by `readdir`.

```ts
interface DirEntry {
  readonly id: string;
  readonly title: string;
  readonly type: "page" | "database";
}
```

### `TreeNode`

A recursive tree node, returned by `walk`.

```ts
interface TreeNode {
  readonly id: string;
  readonly title: string;
  readonly children: Array<TreeNode>;
}
```

### `FsError`

Union of all filesystem error types. Useful for typing catch-all handlers.

```ts
type FsError = FileNotFoundError | FileReadError | FileWriteError;
```

---

## Error Handling

### Filesystem Errors

Exported from both `@rayhanadev/notion-fs` and `@rayhanadev/notion-fs/effect`:

| Error               | `_tag`                | Fields              |
| ------------------- | --------------------- | ------------------- |
| `FileNotFoundError` | `"FileNotFoundError"` | `pageId`, `message` |
| `FileReadError`     | `"FileReadError"`     | `pageId`, `message` |
| `FileWriteError`    | `"FileWriteError"`    | `pageId`, `message` |

All error classes extend `Error`, so they work with both `instanceof` checks (promise consumers) and `_tag` discriminants (Effect consumers).

**Promise-style:**

```ts
import { FileNotFoundError } from "@rayhanadev/notion-fs";

try {
  await notion.read("page-id");
} catch (error) {
  if (error instanceof FileNotFoundError) {
    console.log(`Page ${error.pageId} not found`);
  }
}
```

**Effect-style:**

```ts
import { NotionFs } from "@rayhanadev/notion-fs/effect";
import { Effect } from "effect";

NotionFs.read("page-id").pipe(
  Effect.catchTags({
    FileNotFoundError: (e) => Effect.log(`Page ${e.pageId} not found`),
    FileReadError: (e) => Effect.log(`Read failed: ${e.message}`),
  }),
);
```

### Notion API Errors

Exported from `@rayhanadev/notion-fs/effect` only. These are lower-level errors from the API layer, surfaced when using `NotionApiClient` directly.

| Error                     | `_tag`                      | Fields                      |
| ------------------------- | --------------------------- | --------------------------- |
| `NotionNotFoundError`     | `"NotionNotFoundError"`     | `resourceId`, `message`     |
| `NotionUnauthorizedError` | `"NotionUnauthorizedError"` | `message`                   |
| `NotionRateLimitedError`  | `"NotionRateLimitedError"`  | `retryAfterMs`, `message`   |
| `NotionValidationError`   | `"NotionValidationError"`   | `message`                   |
| `NotionAPIError`          | `"NotionAPIError"`          | `code`, `status`, `message` |

Union type: `NotionError`

---

## Effect API (`@rayhanadev/notion-fs/effect`)

For direct Effect usage with services and layers.

```ts
import { NotionApiClient, NotionFs } from "@rayhanadev/notion-fs/effect";
import { Effect, Layer } from "effect";
```

### NotionFs

**Service tag:** `"NotionFs"`
**Dependencies:** `NotionApiClient`
**Error channel:** `FsError`

High-level filesystem-like API. All methods are available both as instance methods (after yielding the service) and as static accessors.

#### Layer setup

```ts
const FsLayer = NotionFs.Default.pipe(Layer.provide(NotionApiClient.make("ntn_...")));
```

#### Methods

| Method                     | Returns                                                       |
| -------------------------- | ------------------------------------------------------------- |
| `read(pageId)`             | `Effect<string, FileNotFoundError \| FileReadError>`          |
| `write(pageId, markdown)`  | `Effect<void, FileNotFoundError \| FileWriteError>`           |
| `append(pageId, markdown)` | `Effect<void, FileNotFoundError \| FileWriteError>`           |
| `readdir(pageId)`          | `Effect<Array<DirEntry>, FileNotFoundError \| FileReadError>` |
| `mkdir(parentId, title)`   | `Effect<string, FileNotFoundError \| FileWriteError>`         |
| `trash(pageId)`            | `Effect<void, FileNotFoundError \| FileWriteError>`           |
| `remove(pageId)`           | `Effect<void, FileNotFoundError \| FileWriteError>`           |
| `move(pageId, destId)`     | `Effect<void, FileNotFoundError \| FileWriteError>`           |
| `stat(pageId)`             | `Effect<PageMeta, FileNotFoundError \| FileReadError>`        |
| `walk(rootId)`             | `Effect<TreeNode, FsError>`                                   |

#### Usage with static accessors

```ts
const program = NotionFs.read("page-id").pipe(Effect.tap((md) => Effect.log(md)));

Effect.runPromise(program.pipe(Effect.provide(FsLayer)));
```

#### Usage with yielded service

```ts
const program = Effect.gen(function* () {
  const fs = yield* NotionFs;
  const md = yield* fs.read("page-id");
  yield* fs.write("page-id", "# Updated");
  const tree = yield* fs.walk("root-id");
  return tree;
});

Effect.runPromise(program.pipe(Effect.provide(FsLayer)));
```

### NotionApiClient

**Service tag:** `"NotionApiClient"`
**Error channel:** `NotionError`

Low-level wrapper around `@notionhq/client`.

#### `NotionApiClient.make(token: string): Layer<NotionApiClient>`

Create a layer providing the Notion API client.

```ts
const ApiLayer = NotionApiClient.make("ntn_...");
```

#### Methods

| Method                                     | Returns                                            |
| ------------------------------------------ | -------------------------------------------------- |
| `retrievePage(pageId)`                     | `Effect<GetPageResponse, NotionError>`             |
| `retrievePageMarkdown(pageId)`             | `Effect<PageMarkdownResponse, NotionError>`        |
| `updatePageMarkdown(pageId, params)`       | `Effect<PageMarkdownResponse, NotionError>`        |
| `createPage(params)`                       | `Effect<GetPageResponse, NotionError>`             |
| `movePage(pageId, params)`                 | `Effect<unknown, NotionError>`                     |
| `listBlockChildren(blockId, startCursor?)` | `Effect<ListBlockChildrenResponse, NotionError>`   |
| `listAllBlockChildren(blockId)`            | `Effect<Array<GetBlockResponse>, NotionError>`     |
| `appendBlockChildren(blockId, children)`   | `Effect<AppendBlockChildrenResponse, NotionError>` |
| `updateBlock(blockId, params)`             | `Effect<GetBlockResponse, NotionError>`            |
| `deleteBlock(blockId)`                     | `Effect<GetBlockResponse, NotionError>`            |
| `archiveBlock(blockId)`                    | `Effect<GetBlockResponse, NotionError>`            |
| `archivePage(pageId)`                      | `Effect<GetPageResponse, NotionError>`             |

#### Usage

```ts
const program = Effect.gen(function* () {
  const api = yield* NotionApiClient;
  const page = yield* api.retrievePage("page-id");
  const md = yield* api.retrievePageMarkdown("page-id");
});

Effect.runPromise(program.pipe(Effect.provide(ApiLayer)));
```

### `NotionApiClientShape`

The interface behind the `NotionApiClient` service tag. Useful for building test mocks:

```ts
import type { NotionApiClientShape } from "@rayhanadev/notion-fs/effect";
import { Effect, Layer } from "effect";
import { NotionApiClient } from "@rayhanadev/notion-fs/effect";

const mockShape: NotionApiClientShape = {
  retrievePage: (id) => Effect.succeed({ id } as never),
  retrievePageMarkdown: (id) =>
    Effect.succeed({
      object: "page_markdown",
      id,
      markdown: "# Mock",
      truncated: false,
      unknown_block_ids: [],
    } as never),
  // ... other methods
};

const TestLayer = Layer.succeed(NotionApiClient, mockShape);
```

### `mapNotionError(error: unknown): NotionError`

Maps raw `@notionhq/client` errors into typed `NotionError` variants.

```ts
import { mapNotionError } from "@rayhanadev/notion-fs/effect";

try {
  await rawNotionClient.pages.retrieve({ page_id: "bad-id" });
} catch (err) {
  const typed = mapNotionError(err);
  // typed._tag === "NotionNotFoundError"
}
```
