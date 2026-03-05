import { describe, expect, it } from "bun:test";
import { Effect } from "effect";
import { APIErrorCode, APIResponseError } from "@notionhq/client";
import { mapNotionError, NotionApiClient } from "./index";
import type { NotionNotFoundError, NotionRateLimitedError, NotionAPIError } from "./errors";

const makeApiResponseError = (code: string, status: number, message: string) =>
  new APIResponseError({
    code: code as never,
    message,
    status,
    headers: {},
    rawBodyText: "",
    additional_data: undefined,
    request_id: undefined,
  } as never);

describe("mapNotionError", () => {
  it("maps ObjectNotFound to NotionNotFoundError", () => {
    const err = mapNotionError(makeApiResponseError(APIErrorCode.ObjectNotFound, 404, "Not found"));
    expect(err._tag).toBe("NotionNotFoundError");
    expect((err as NotionNotFoundError).resourceId).toBe("unknown");
  });

  it("maps Unauthorized to NotionUnauthorizedError", () => {
    const err = mapNotionError(
      makeApiResponseError(APIErrorCode.Unauthorized, 401, "Unauthorized"),
    );
    expect(err._tag).toBe("NotionUnauthorizedError");
  });

  it("maps RestrictedResource to NotionUnauthorizedError", () => {
    const err = mapNotionError(
      makeApiResponseError(APIErrorCode.RestrictedResource, 403, "Restricted"),
    );
    expect(err._tag).toBe("NotionUnauthorizedError");
  });

  it("maps RateLimited to NotionRateLimitedError", () => {
    const err = mapNotionError(makeApiResponseError(APIErrorCode.RateLimited, 429, "Rate limited"));
    expect(err._tag).toBe("NotionRateLimitedError");
    expect((err as NotionRateLimitedError).retryAfterMs).toBe(1000);
  });

  it("maps ValidationError to NotionValidationError", () => {
    const err = mapNotionError(makeApiResponseError(APIErrorCode.ValidationError, 400, "Invalid"));
    expect(err._tag).toBe("NotionValidationError");
  });

  it("maps InvalidRequest to NotionValidationError", () => {
    const err = mapNotionError(
      makeApiResponseError(APIErrorCode.InvalidRequest, 400, "Bad request"),
    );
    expect(err._tag).toBe("NotionValidationError");
  });

  it("maps InvalidJSON to NotionValidationError", () => {
    const err = mapNotionError(makeApiResponseError(APIErrorCode.InvalidJSON, 400, "Bad JSON"));
    expect(err._tag).toBe("NotionValidationError");
  });

  it("maps InvalidRequestURL to NotionValidationError", () => {
    const err = mapNotionError(
      makeApiResponseError(APIErrorCode.InvalidRequestURL, 400, "Bad URL"),
    );
    expect(err._tag).toBe("NotionValidationError");
  });

  it("maps InternalServerError to NotionAPIError", () => {
    const err = mapNotionError(
      makeApiResponseError(APIErrorCode.InternalServerError, 500, "Server error"),
    );
    expect(err._tag).toBe("NotionAPIError");
    expect((err as NotionAPIError).status).toBe(500);
  });

  it("maps ServiceUnavailable to NotionAPIError", () => {
    const err = mapNotionError(
      makeApiResponseError(APIErrorCode.ServiceUnavailable, 503, "Unavailable"),
    );
    expect(err._tag).toBe("NotionAPIError");
  });

  it("maps ConflictError to NotionAPIError", () => {
    const err = mapNotionError(makeApiResponseError(APIErrorCode.ConflictError, 409, "Conflict"));
    expect(err._tag).toBe("NotionAPIError");
  });

  it("maps non-APIResponseError to NotionAPIError with unknown code", () => {
    const err = mapNotionError(new Error("Random error"));
    expect(err._tag).toBe("NotionAPIError");
    expect((err as NotionAPIError).code).toBe("unknown");
    expect((err as NotionAPIError).message).toBe("Random error");
  });

  it("maps non-Error value to NotionAPIError", () => {
    const err = mapNotionError("string error");
    expect(err._tag).toBe("NotionAPIError");
    expect((err as NotionAPIError).code).toBe("unknown");
    expect((err as NotionAPIError).message).toBe("string error");
  });
});

describe("service construction", () => {
  it("constructs the service and exposes all methods", async () => {
    const ApiLayer = NotionApiClient.make("test-token");

    const program = Effect.gen(function* () {
      const api = yield* NotionApiClient;
      expect(api).toBeTruthy();
      expect(typeof api.retrievePage).toBe("function");
      expect(typeof api.createPage).toBe("function");
      expect(typeof api.movePage).toBe("function");
      expect(typeof api.listBlockChildren).toBe("function");
      expect(typeof api.listAllBlockChildren).toBe("function");
      expect(typeof api.appendBlockChildren).toBe("function");
      expect(typeof api.updateBlock).toBe("function");
      expect(typeof api.deleteBlock).toBe("function");
      expect(typeof api.archiveBlock).toBe("function");
      expect(typeof api.archivePage).toBe("function");
    });
    await Effect.runPromise(program.pipe(Effect.provide(ApiLayer)));
  });
});
