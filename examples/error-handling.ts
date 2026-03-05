/**
 * Handling errors from the client.
 *
 * All errors extend Error so you can use instanceof checks.
 * Each error also has a `_tag` discriminant for switch-based handling.
 *
 * Usage: NOTION_API_TOKEN=ntn_... bun run examples/error-handling.ts
 */
import {
  createClient,
  FileNotFoundError,
  FileReadError,
  FileWriteError,
} from "@rayhanadev/notion-fs";

const notion = createClient({ token: process.env.NOTION_API_TOKEN! });

// --- instanceof pattern ---

try {
  await notion.read("nonexistent-page-id");
} catch (error) {
  if (error instanceof FileNotFoundError) {
    console.log(`Page not found: ${error.pageId}`);
  } else if (error instanceof FileReadError) {
    console.log(`Read failed: ${error.message}`);
  } else {
    throw error;
  }
}

// --- _tag discriminant pattern ---

try {
  await notion.write("nonexistent-page-id", "# Hello");
} catch (error) {
  const tagged = error as { _tag?: string };
  switch (tagged._tag) {
    case "FileNotFoundError":
      console.log("Page does not exist.");
      break;
    case "FileWriteError":
      console.log("Write failed:", (error as FileWriteError).message);
      break;
    default:
      throw error;
  }
}
