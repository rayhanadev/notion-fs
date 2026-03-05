import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { hasCredentials, runFs, TEST_PAGE_ID } from "../utils/tests/e2e-runner";

const describeE2E = hasCredentials ? describe : describe.skip;

describeE2E("NotionFs round-trip (e2e)", () => {
  let scratchPageId: string;

  beforeAll(async () => {
    scratchPageId = await runFs((fs) => fs.mkdir(TEST_PAGE_ID, `e2e-scratch-${Date.now()}`));
  }, 30000);

  afterAll(async () => {
    if (scratchPageId) {
      await runFs((fs) => fs.trash(scratchPageId));
    }
  }, 30000);

  it(
    "write then read round-trips markdown",
    async () => {
      const markdown = "# Round Trip\n\nHello from the test suite.\n\n- item 1\n- item 2\n";
      await runFs((fs) => fs.write(scratchPageId, markdown));

      const result = await runFs((fs) => fs.read(scratchPageId));
      expect(result).toContain("# Round Trip");
      expect(result).toContain("Hello from the test suite.");
      expect(result).toContain("item 1");
      expect(result).toContain("item 2");
    },
    { timeout: 30000 },
  );

  it(
    "write overwrites previous content",
    async () => {
      await runFs((fs) => fs.write(scratchPageId, "First version"));
      await runFs((fs) => fs.write(scratchPageId, "Second version"));

      const result = await runFs((fs) => fs.read(scratchPageId));
      expect(result).toContain("Second version");
      expect(result).not.toContain("First version");
    },
    { timeout: 30000 },
  );

  it(
    "append adds content without removing existing",
    async () => {
      await runFs((fs) => fs.write(scratchPageId, "Base content"));
      await runFs((fs) => fs.append(scratchPageId, "\n\nAppended content"));

      const result = await runFs((fs) => fs.read(scratchPageId));
      expect(result).toContain("Base content");
      expect(result).toContain("Appended content");
    },
    { timeout: 30000 },
  );

  it(
    "write to empty page works",
    async () => {
      const emptyPageId = await runFs((fs) => fs.mkdir(scratchPageId, `empty-${Date.now()}`));

      await runFs((fs) => fs.write(emptyPageId, "Written to empty page"));

      const result = await runFs((fs) => fs.read(emptyPageId));
      expect(result).toContain("Written to empty page");

      await runFs((fs) => fs.trash(emptyPageId));
    },
    { timeout: 60000 },
  );

  it(
    "append to empty page works",
    async () => {
      const emptyPageId = await runFs((fs) =>
        fs.mkdir(scratchPageId, `empty-append-${Date.now()}`),
      );

      await runFs((fs) => fs.append(emptyPageId, "Appended to empty page"));

      const result = await runFs((fs) => fs.read(emptyPageId));
      expect(result).toContain("Appended to empty page");

      await runFs((fs) => fs.trash(emptyPageId));
    },
    { timeout: 60000 },
  );
});
