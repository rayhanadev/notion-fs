import { describe, expect, it } from "bun:test";
import { Effect, Exit, Layer } from "effect";
import { NotionFs } from "./index";
import { makeTestNotionApiClient } from "../utils/tests/layers";

// ─── Test runner ────────────────────────────────────────────────────────

function runFs<A, E>(
  mock: ReturnType<typeof makeTestNotionApiClient>,
  f: (fs: NotionFs) => Effect.Effect<A, E, never>,
) {
  const TestFsLayer = NotionFs.Default.pipe(Layer.provide(mock.layer));

  const program = Effect.gen(function* () {
    const fs = yield* NotionFs;
    return yield* f(fs);
  });

  return Effect.runSync(program.pipe(Effect.provide(TestFsLayer)));
}

function runFsExit<A, E>(
  mock: ReturnType<typeof makeTestNotionApiClient>,
  f: (fs: NotionFs) => Effect.Effect<A, E, never>,
): Exit.Exit<A, E> {
  const TestFsLayer = NotionFs.Default.pipe(Layer.provide(mock.layer));

  const program = Effect.gen(function* () {
    const fs = yield* NotionFs;
    return yield* f(fs);
  });

  return Effect.runSyncExit(program.pipe(Effect.provide(TestFsLayer)));
}

// ─── Tests ──────────────────────────────────────────────────────────────

describe("NotionFs.stat", () => {
  it("returns page metadata", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "", "My Page");

    const result = runFs(mock, (fs) => fs.stat("page-1"));
    expect(result.id).toBe("page-1");
    expect(result.title).toBe("My Page");
    expect(result.archived).toBe(false);
    expect(result.url).toContain("page-1");
  });

  it("returns archived status", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "", "Archived Page");
    mock.pages.get("page-1")!.archived = true;

    const result = runFs(mock, (fs) => fs.stat("page-1"));
    expect(result.archived).toBe(true);
  });
});

describe("NotionFs.readdir", () => {
  it("lists child pages and databases", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPage("root", [
      { id: "child-1", type: "child_page", has_children: false, child_page: { title: "Sub Page" } },
      {
        id: "child-2",
        type: "child_database",
        has_children: false,
        child_database: { title: "Tasks DB" },
      },
      { id: "block-1", type: "paragraph", has_children: false, paragraph: { rich_text: [] } },
    ]);

    const result = runFs(mock, (fs) => fs.readdir("root"));
    expect(result).toHaveLength(2);
    expect(result[0]!.id).toBe("child-1");
    expect(result[0]!.title).toBe("Sub Page");
    expect(result[0]!.type).toBe("page");
    expect(result[1]!.id).toBe("child-2");
    expect(result[1]!.title).toBe("Tasks DB");
    expect(result[1]!.type).toBe("database");
  });

  it("returns empty for pages without children", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPage("empty", []);

    const result = runFs(mock, (fs) => fs.readdir("empty"));
    expect(result).toHaveLength(0);
  });

  it("filters out non-page/database blocks", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPage("root", [
      { id: "b1", type: "paragraph", has_children: false, paragraph: { rich_text: [] } },
      { id: "b2", type: "heading_1", has_children: false, heading_1: { rich_text: [] } },
    ]);

    const result = runFs(mock, (fs) => fs.readdir("root"));
    expect(result).toHaveLength(0);
  });
});

describe("NotionFs.read", () => {
  it("reads page content as markdown", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "# Hello\n\nWorld");

    const result = runFs(mock, (fs) => fs.read("page-1"));
    expect(result).toContain("# Hello");
    expect(result).toContain("World");
  });

  it("reads empty page as empty markdown", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("empty", "");

    const result = runFs(mock, (fs) => fs.read("empty"));
    expect(result.trim()).toBe("");
  });

  it("returns FileNotFoundError for non-existent page", () => {
    const mock = makeTestNotionApiClient();

    const exit = runFsExit(mock, (fs) => fs.read("non-existent"));
    expect(Exit.isFailure(exit)).toBe(true);
    if (Exit.isFailure(exit)) {
      const error = exit.cause.toJSON();
      expect(JSON.stringify(error)).toContain("FileNotFoundError");
    }
  });
});

describe("NotionFs.write", () => {
  it("replaces page content via markdown API", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "Old content");

    runFs(mock, (fs) => fs.write("page-1", "# New Content\n\nNew paragraph"));

    expect(mock.updatePageMarkdownCalls).toHaveLength(1);
    const call = mock.updatePageMarkdownCalls[0]!;
    expect(call.pageId).toBe("page-1");
    expect(call.params.type).toBe("replace_content_range");
    if (call.params.type === "replace_content_range") {
      expect(call.params.replace_content_range.content).toBe("# New Content\n\nNew paragraph");
      expect(call.params.replace_content_range.content_range).toBe("Old content");
    }
  });

  it("inserts content directly on empty page", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "");

    runFs(mock, (fs) => fs.write("page-1", "New content"));

    // Should use insert_content (no seeding via appendBlockChildren)
    expect(mock.appendedBlocks).toHaveLength(0);
    expect(mock.updatePageMarkdownCalls).toHaveLength(1);
    const call = mock.updatePageMarkdownCalls[0]!;
    expect(call.params.type).toBe("insert_content");
    if (call.params.type === "insert_content") {
      expect(call.params.insert_content.content).toBe("New content");
    }
  });

  it("stores new content after write", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "Old content");

    runFs(mock, (fs) => fs.write("page-1", "New content"));

    expect(mock.pages.get("page-1")!.markdownContent).toBe("New content");
  });

  it("returns FileNotFoundError for non-existent page", () => {
    const mock = makeTestNotionApiClient();

    const exit = runFsExit(mock, (fs) => fs.write("non-existent", "content"));
    expect(Exit.isFailure(exit)).toBe(true);
    if (Exit.isFailure(exit)) {
      const error = exit.cause.toJSON();
      expect(JSON.stringify(error)).toContain("FileNotFoundError");
    }
  });
});

describe("NotionFs.append", () => {
  it("inserts content at end of non-empty page", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "Line 1\nLine 2\nLine 3");

    runFs(mock, (fs) => fs.append("page-1", "Appended content"));

    expect(mock.updatePageMarkdownCalls).toHaveLength(1);
    const call = mock.updatePageMarkdownCalls[0]!;
    expect(call.params.type).toBe("insert_content");
    if (call.params.type === "insert_content") {
      expect(call.params.insert_content.content).toBe("Appended content");
    }
  });

  it("inserts content directly on empty page", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "");

    runFs(mock, (fs) => fs.append("page-1", "New content"));

    // Should use insert_content directly (no seeding via appendBlockChildren)
    expect(mock.appendedBlocks).toHaveLength(0);
    expect(mock.updatePageMarkdownCalls).toHaveLength(1);
    const call = mock.updatePageMarkdownCalls[0]!;
    expect(call.params.type).toBe("insert_content");
    if (call.params.type === "insert_content") {
      expect(call.params.insert_content.content).toBe("New content");
    }
  });

  it("retries with more trailing lines on ambiguous match", () => {
    const mock = makeTestNotionApiClient();
    // Content where last line appears multiple times
    mock.setupPageMarkdown("page-1", "repeated\nrepeated\nunique ending");

    runFs(mock, (fs) => fs.append("page-1", "Appended"));

    // First attempt with "unique ending" should succeed (unique)
    expect(mock.updatePageMarkdownCalls).toHaveLength(1);
    const call = mock.updatePageMarkdownCalls[0]!;
    expect(call.params.type).toBe("insert_content");
  });

  it("retries with progressively more trailing lines on ambiguous match", () => {
    const mock = makeTestNotionApiClient();
    // Last two lines are identical — first attempt ("same") hits ambiguity,
    // second attempt ("same\nsame") also hits ambiguity,
    // third attempt ("unique\nsame\nsame") succeeds (unique)
    mock.setupPageMarkdown("page-1", "unique\nsame\nsame");

    runFs(mock, (fs) => fs.append("page-1", "Appended"));

    // Should have failed once (ambiguous "same") then succeeded with "same\nsame" (unique)
    expect(mock.updatePageMarkdownCalls.length).toBe(2);
    expect(mock.updatePageMarkdownCalls[0]!.params.type).toBe("insert_content");
    expect(mock.updatePageMarkdownCalls[1]!.params.type).toBe("insert_content");
    const lastCall = mock.updatePageMarkdownCalls[1]!;
    if (lastCall.params.type === "insert_content") {
      expect(lastCall.params.insert_content.after).toBe("same\nsame");
    }
  });

  it("does not delete existing blocks", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "Existing content");

    runFs(mock, (fs) => fs.append("page-1", "More content"));

    expect(mock.deletedBlocks).toHaveLength(0);
  });

  it("rethrows non-ambiguity errors during insert", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "Some content");
    mock.setInsertErrorOverride({ _tag: "NotionAPIError", message: "Server error" });

    const exit = runFsExit(mock, (fs) => fs.append("page-1", "Appended"));
    expect(Exit.isFailure(exit)).toBe(true);
    if (Exit.isFailure(exit)) {
      const error = exit.cause.toJSON();
      expect(JSON.stringify(error)).toContain("FileWriteError");
    }
  });

  it("falls back to full replace when all inserts hit ambiguity", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "line A\nline B");
    mock.setForceInsertAmbiguity(true);

    runFs(mock, (fs) => fs.append("page-1", "Appended"));

    const lastCall = mock.updatePageMarkdownCalls[mock.updatePageMarkdownCalls.length - 1]!;
    expect(lastCall.params.type).toBe("replace_content_range");
    if (lastCall.params.type === "replace_content_range") {
      expect(lastCall.params.replace_content_range.content).toBe("line A\nline B\nAppended");
    }
  });
});

describe("NotionFs.mkdir", () => {
  it("creates a child page and returns its id", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPage("parent", []);

    const result = runFs(mock, (fs) => fs.mkdir("parent", "New Child"));
    expect(result).toBeTruthy();
    expect(typeof result).toBe("string");
  });
});

describe("NotionFs.trash", () => {
  it("archives a page", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "");

    runFs(mock, (fs) => fs.trash("page-1"));

    const page = mock.pages.get("page-1");
    expect(page!.archived).toBe(true);
  });
});

describe("NotionFs.remove", () => {
  it("deletes a block", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "");

    runFs(mock, (fs) => fs.remove("page-1"));

    expect(mock.deletedBlocks).toContain("page-1");
  });
});

describe("NotionFs.move", () => {
  it("calls movePage on the api", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("page-1", "");

    runFs(mock, (fs) => fs.move("page-1", "dest-1"));

    expect(mock.movedPages.length).toBeGreaterThan(0);
    expect(mock.movedPages[0]!.pageId).toBe("page-1");
  });
});

describe("NotionFs.walk", () => {
  it("builds a tree from nested pages", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPage("root", [
      {
        id: "child-1",
        type: "child_page",
        has_children: false,
        child_page: { title: "Child One" },
      },
    ]);
    mock.setupPageMarkdown("child-1", "", "Child One");

    const tree = runFs(mock, (fs) => fs.walk("root"));
    expect(tree.id).toBe("root");
    expect(tree.title).toBe("Test Page");
    expect(tree.children).toHaveLength(1);
    expect(tree.children[0]!.id).toBe("child-1");
    expect(tree.children[0]!.title).toBe("Child One");
    expect(tree.children[0]!.children).toHaveLength(0);
  });

  it("handles leaf pages with no children", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPageMarkdown("leaf", "", "Leaf Page");

    const tree = runFs(mock, (fs) => fs.walk("leaf"));
    expect(tree.id).toBe("leaf");
    expect(tree.children).toHaveLength(0);
  });

  it("includes databases as leaf nodes", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPage("root", [
      {
        id: "db-1",
        type: "child_database",
        has_children: false,
        child_database: { title: "My DB" },
      },
    ]);

    const tree = runFs(mock, (fs) => fs.walk("root"));
    expect(tree.children).toHaveLength(1);
    expect(tree.children[0]!.id).toBe("db-1");
    expect(tree.children[0]!.title).toBe("My DB");
    expect(tree.children[0]!.children).toHaveLength(0);
  });

  it("handles deep nesting (3 levels)", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPage("root", [
      { id: "child-1", type: "child_page", has_children: false, child_page: { title: "Level 1" } },
    ]);
    mock.setupPage(
      "child-1",
      [
        {
          id: "child-2",
          type: "child_page",
          has_children: false,
          child_page: { title: "Level 2" },
        },
      ],
      "Level 1",
    );
    mock.setupPageMarkdown("child-2", "", "Level 2");

    const tree = runFs(mock, (fs) => fs.walk("root"));
    expect(tree.children).toHaveLength(1);
    expect(tree.children[0]!.children).toHaveLength(1);
    expect(tree.children[0]!.children[0]!.id).toBe("child-2");
    expect(tree.children[0]!.children[0]!.title).toBe("Level 2");
  });

  it("handles mixed child pages and databases", () => {
    const mock = makeTestNotionApiClient();
    mock.setupPage("root", [
      { id: "p1", type: "child_page", has_children: false, child_page: { title: "Page" } },
      {
        id: "db1",
        type: "child_database",
        has_children: false,
        child_database: { title: "Database" },
      },
      { id: "p2", type: "child_page", has_children: false, child_page: { title: "Page 2" } },
    ]);
    mock.setupPageMarkdown("p1", "", "Page");
    mock.setupPageMarkdown("p2", "", "Page 2");

    const tree = runFs(mock, (fs) => fs.walk("root"));
    expect(tree.children).toHaveLength(3);
  });
});
