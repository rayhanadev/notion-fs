import { Cause, Effect, Exit, Layer } from "effect";
import { NotionApiClient } from "./api";
import { NotionFs } from "./fs";
import type { ClientOptions, NotionFsClient } from "./types";

export type { ClientOptions, NotionFsClient } from "./types";

/**
 * Create a Notion filesystem client from an API token.
 *
 * Returns a {@link NotionFsClient} whose methods return plain `Promise` values.
 * On failure, methods throw typed errors ({@link FileNotFoundError},
 * {@link FileReadError}, {@link FileWriteError}).
 *
 * @public
 * @param options - Client configuration including the Notion integration token.
 * @returns A {@link NotionFsClient} with filesystem-like operations.
 *
 * @example
 * ```ts
 * import { createClient } from "notion2docs";
 *
 * const client = createClient({ token: "ntn_abc123..." });
 *
 * // Read a page
 * const markdown = await client.read("page-id");
 *
 * // Write content
 * await client.write("page-id", "# Hello\n\nWorld.");
 *
 * // List children
 * const entries = await client.readdir("parent-id");
 *
 * // Walk the tree
 * const tree = await client.walk("root-id");
 * ```
 */
export function createClient(options: ClientOptions): NotionFsClient {
  const fsLayer = NotionFs.Default.pipe(Layer.provide(NotionApiClient.make(options.token)));
  return buildClient(fsLayer);
}

/**
 * Build a client from a pre-built `NotionFs` layer.
 *
 * @param fsLayer - A layer providing the `NotionFs` service.
 * @returns A {@link NotionFsClient} backed by the given layer.
 * @internal Exported for testing only.
 */
export function buildClient(fsLayer: Layer.Layer<NotionFs>): NotionFsClient {
  const run = <A, E>(effect: Effect.Effect<A, E, NotionFs>): Promise<A> => {
    const stackHolder = {} as { stack?: string };
    Error.captureStackTrace(stackHolder, run);
    return Effect.runPromiseExit(effect.pipe(Effect.provide(fsLayer))).then((exit) => {
      if (Exit.isSuccess(exit)) return exit.value;
      const option = Cause.failureOption(exit.cause);
      const error = option._tag === "Some" ? option.value : Cause.squash(exit.cause);
      if (error instanceof Error && stackHolder.stack) {
        error.stack = `${error.name}: ${error.message}\n${stackHolder.stack.split("\n").slice(1).join("\n")}`;
      }
      throw error;
    });
  };

  return {
    read: (pageId) => run(NotionFs.read(pageId)),
    write: (pageId, markdown) => run(NotionFs.write(pageId, markdown)),
    append: (pageId, markdown) => run(NotionFs.append(pageId, markdown)),
    readdir: (pageId) => run(NotionFs.readdir(pageId)),
    mkdir: (parentId, title) => run(NotionFs.mkdir(parentId, title)),
    trash: (pageId) => run(NotionFs.trash(pageId)),
    remove: (pageId) => run(NotionFs.remove(pageId)),
    move: (pageId, destId) => run(NotionFs.move(pageId, destId)),
    stat: (pageId) => run(NotionFs.stat(pageId)),
    walk: (rootId) => run(NotionFs.walk(rootId)),
  };
}
