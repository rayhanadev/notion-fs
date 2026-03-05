import { Effect, Layer } from "effect";
import { NotionFs } from "../../fs";
import { NotionApiClient } from "../../api";
import { NOTION_TOKEN, TEST_PAGE_ID } from "./constants";

export { TEST_PAGE_ID };

export const hasCredentials = Boolean(NOTION_TOKEN && TEST_PAGE_ID);

const FsLayer = NotionFs.Default.pipe(
  Layer.provide(NotionApiClient.make(NOTION_TOKEN ?? "unused")),
);

export function runFs<A, E>(f: (fs: NotionFs) => Effect.Effect<A, E, never>): Promise<A> {
  const program = Effect.gen(function* () {
    const fs = yield* NotionFs;
    return yield* f(fs);
  });
  return Effect.runPromise(program.pipe(Effect.provide(FsLayer)));
}
