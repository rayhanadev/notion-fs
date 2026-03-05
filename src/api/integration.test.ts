import { describe, expect, it } from "bun:test";
import { Effect } from "effect";
import { NotionApiClient, type NotionApiClientShape } from "./index";
import { NOTION_TOKEN, TEST_PAGE_ID } from "../utils/tests/constants";

// ─── Authenticated integration tests (require NOTION_API_TOKEN) ─────────

const hasCredentials = Boolean(NOTION_TOKEN && TEST_PAGE_ID);
const describeIntegration = hasCredentials ? describe : describe.skip;

// Only constructed when credentials are available; guarded by describeIntegration.
const AuthApiLayer = NotionApiClient.make(NOTION_TOKEN ?? "unused");

const runApi = <A, E>(f: (api: NotionApiClientShape) => Effect.Effect<A, E, never>) => {
  const program = Effect.gen(function* () {
    const api = yield* NotionApiClient;
    return yield* f(api);
  });
  return Effect.runPromise(program.pipe(Effect.provide(AuthApiLayer)));
};

describeIntegration("NotionApiClient.retrievePage", () => {
  it("retrieves a known page", async () => {
    const result = await runApi((api) => api.retrievePage(TEST_PAGE_ID));
    expect(result).toBeTruthy();
    expect((result as { id: string }).id).toBeTruthy();
  });

  it("fails with NotionNotFoundError for bogus id", async () => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const api = yield* NotionApiClient;
        return yield* api.retrievePage("00000000-0000-0000-0000-000000000000").pipe(
          Effect.matchEffect({
            onFailure: (e) => Effect.succeed(e),
            onSuccess: () => Effect.succeed(null),
          }),
        );
      }).pipe(Effect.provide(AuthApiLayer)),
    );
    expect(result).toBeTruthy();
    expect((result as { _tag: string })._tag).toBe("NotionNotFoundError");
  });
});

describeIntegration("NotionApiClient.listBlockChildren", () => {
  it("lists children of a known page", async () => {
    const result = await runApi((api) => api.listBlockChildren(TEST_PAGE_ID));
    expect(result).toBeTruthy();
    expect(result.results).toBeTruthy();
    expect(Array.isArray(result.results)).toBe(true);
  });
});

describeIntegration("NotionApiClient.listAllBlockChildren", () => {
  it("lists all children of a known page", async () => {
    const result = await runApi((api) => api.listAllBlockChildren(TEST_PAGE_ID));
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });
});

// ─── Validation error mapping (real token, invalid params) ──────────────

describeIntegration("error mapping - validation errors", () => {
  it(
    "maps validation error for updateBlock with invalid params",
    async () => {
      const result = await Effect.runPromise(
        Effect.gen(function* () {
          const api = yield* NotionApiClient;
          return yield* api
            .updateBlock("00000000-0000-0000-0000-000000000000", {
              paragraph: { rich_text: "invalid-not-an-array" },
            } as never)
            .pipe(
              Effect.matchEffect({
                onFailure: (e) => Effect.succeed(e),
                onSuccess: () => Effect.succeed(null),
              }),
            );
        }).pipe(Effect.provide(AuthApiLayer)),
      );
      expect(result).toBeTruthy();
      const tag = (result as { _tag: string })._tag;
      // Could be NotionValidationError or NotionNotFoundError depending on
      // whether Notion validates params before checking resource existence
      expect(["NotionValidationError", "NotionNotFoundError"]).toContain(tag);
    },
    { timeout: 30000 },
  );

  it(
    "maps validation error for appendBlockChildren with malformed blocks",
    async () => {
      const result = await Effect.runPromise(
        Effect.gen(function* () {
          const api = yield* NotionApiClient;
          return yield* api
            .appendBlockChildren(TEST_PAGE_ID, [
              { type: "invalid_block_type", invalid_block_type: {} } as never,
            ])
            .pipe(
              Effect.matchEffect({
                onFailure: (e) => Effect.succeed(e),
                onSuccess: () => Effect.succeed(null),
              }),
            );
        }).pipe(Effect.provide(AuthApiLayer)),
      );
      expect(result).toBeTruthy();
      const tag = (result as { _tag: string })._tag;
      expect(tag).toBe("NotionValidationError");
    },
    { timeout: 30000 },
  );
});

// ─── Error mapping integration tests (fake token, real SDK) ─────────────
// Uses a fake token to trigger Unauthorized errors, verifying the actual
// mapNotionError code path in the service module.

const FakeApiLayer = NotionApiClient.make("ntn_fake_integration_test_token");

const catchErrorTag = (f: (api: NotionApiClientShape) => Effect.Effect<unknown, unknown, never>) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const api = yield* NotionApiClient;
      return yield* f(api).pipe(
        Effect.matchEffect({
          onFailure: (e) => Effect.succeed((e as { _tag: string })._tag),
          onSuccess: () => Effect.succeed("no-error"),
        }),
      );
    }).pipe(Effect.provide(FakeApiLayer)),
  );

describe("error mapping via real SDK (fake token)", () => {
  it(
    "maps unauthorized for retrievePage",
    async () => {
      const tag = await catchErrorTag((api) => api.retrievePage("some-id"));
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );

  it(
    "maps unauthorized for listBlockChildren",
    async () => {
      const tag = await catchErrorTag((api) => api.listBlockChildren("some-id"));
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );

  it(
    "maps unauthorized for deleteBlock",
    async () => {
      const tag = await catchErrorTag((api) => api.deleteBlock("some-id"));
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );

  it(
    "maps unauthorized for updateBlock",
    async () => {
      const tag = await catchErrorTag((api) => api.updateBlock("some-id", {} as never));
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );

  it(
    "maps unauthorized for archiveBlock",
    async () => {
      const tag = await catchErrorTag((api) => api.archiveBlock("some-id"));
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );

  it(
    "maps unauthorized for appendBlockChildren",
    async () => {
      const tag = await catchErrorTag((api) => api.appendBlockChildren("some-id", []));
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );

  it(
    "maps unauthorized for createPage",
    async () => {
      const tag = await catchErrorTag((api) =>
        api.createPage({
          parent: { type: "page_id", page_id: "some-parent" },
          properties: {},
        } as never),
      );
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );

  it(
    "maps unauthorized for movePage",
    async () => {
      const tag = await catchErrorTag((api) =>
        api.movePage("some-id", {
          new_parent: { type: "page_id", page_id: "dest" },
        } as never),
      );
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );

  it(
    "maps unauthorized for retrievePageMarkdown",
    async () => {
      const tag = await catchErrorTag((api) => api.retrievePageMarkdown("some-id"));
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );

  it(
    "maps unauthorized for updatePageMarkdown",
    async () => {
      const tag = await catchErrorTag((api) =>
        api.updatePageMarkdown("some-id", {
          type: "replace_content_range",
          replace_content_range: {
            content: "new",
            content_range: "old",
          },
        }),
      );
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );

  it(
    "maps unauthorized for listAllBlockChildren",
    async () => {
      const tag = await catchErrorTag((api) => api.listAllBlockChildren("some-id"));
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );

  it(
    "maps unauthorized for archivePage",
    async () => {
      const tag = await catchErrorTag((api) => api.archivePage("some-id"));
      expect(tag).toBe("NotionUnauthorizedError");
    },
    { timeout: 30000 },
  );
});
