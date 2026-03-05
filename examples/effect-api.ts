/**
 * Using the Effect API for composable, typed error handling.
 *
 * The Effect API gives you full control over error channels, concurrency,
 * and service composition.
 *
 * Usage: NOTION_API_TOKEN=ntn_... PAGE_ID=... bun run examples/effect-api.ts
 */
import { NotionApiClient, NotionFs } from "@rayhanadev/notion-fs/effect";
import { Effect, Layer, Match } from "effect";

const ApiLayer = NotionApiClient.make(process.env.NOTION_API_TOKEN!);
const FsLayer = NotionFs.Default.pipe(Layer.provide(ApiLayer));

const pageId = process.env.PAGE_ID!;

const program = Effect.gen(function* () {
  // Read page content
  const markdown = yield* NotionFs.read(pageId);
  yield* Effect.log(`Read ${markdown.length} characters`);

  // Get page metadata
  const meta = yield* NotionFs.stat(pageId);
  yield* Effect.log(`Title: ${meta.title}, Last edited: ${meta.lastEditedTime}`);

  // List children
  const children = yield* NotionFs.readdir(pageId);
  yield* Effect.log(`Found ${children.length} child pages`);

  return markdown;
}).pipe(
  // Pattern match on the error channel for logging
  Effect.tapError((error) =>
    Match.value(error).pipe(
      Match.tag("FileNotFoundError", (e) => Effect.log(`Page not found: ${e.pageId}`)),
      Match.tag("FileReadError", (e) => Effect.log(`Read failed: ${e.message}`)),
      Match.exhaustive,
    ),
  ),
  Effect.provide(FsLayer),
);

Effect.runPromise(program).then(console.log).catch(console.error);
