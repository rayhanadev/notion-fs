import { describe, expect, it } from "bun:test";
import { hasCredentials, runFs, TEST_PAGE_ID } from "../utils/tests/e2e-runner";

const describeIntegration = hasCredentials ? describe : describe.skip;

describeIntegration("NotionFs.stat (integration)", () => {
  it(
    "returns metadata for a known page",
    async () => {
      const result = await runFs((fs) => fs.stat(TEST_PAGE_ID));
      expect(result.id).toBeTruthy();
      expect(result.title).toBeTruthy();
      expect(typeof result.archived).toBe("boolean");
      expect(result.url).toContain("notion");
    },
    { timeout: 30000 },
  );
});

describeIntegration("NotionFs.readdir (integration)", () => {
  it(
    "lists children of a known page",
    async () => {
      const result = await runFs((fs) => fs.readdir(TEST_PAGE_ID));
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);
      for (const entry of result) {
        expect(entry.id).toBeTruthy();
        expect(entry.title).toBeTruthy();
        expect(["page", "database"]).toContain(entry.type);
      }
    },
    { timeout: 30000 },
  );
});

describeIntegration("NotionFs.read (integration)", () => {
  it(
    "reads a known page as markdown",
    async () => {
      const result = await runFs((fs) => fs.read(TEST_PAGE_ID));
      expect(typeof result).toBe("string");
      expect(result.length).toBeGreaterThan(0);
    },
    { timeout: 30000 },
  );
});

describeIntegration("NotionFs.walk (integration)", () => {
  it(
    "walks the tree from a known root",
    async () => {
      const tree = await runFs((fs) => fs.walk(TEST_PAGE_ID));
      expect(tree.id.replace(/-/g, "")).toBe(TEST_PAGE_ID.replace(/-/g, ""));
      expect(tree.title).toBeTruthy();
      expect(Array.isArray(tree.children)).toBe(true);
      expect(tree.children.length).toBeGreaterThan(0);
    },
    { timeout: 30000 },
  );
});
