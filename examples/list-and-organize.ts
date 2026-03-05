/**
 * List child pages and organize them — move pages matching a pattern into a subfolder.
 *
 * Usage: NOTION_API_TOKEN=ntn_... PARENT_ID=... PATTERN=draft bun run examples/list-and-organize.ts
 */
import { createClient } from "@rayhanadev/notion-fs";

const notion = createClient({ token: process.env.NOTION_API_TOKEN! });
const parentId = process.env.PARENT_ID!;
const pattern = process.env.PATTERN ?? "draft";

const entries = await notion.readdir(parentId);
console.log(`Found ${entries.length} children:`);
for (const entry of entries) {
  console.log(`  [${entry.type}] ${entry.title} (${entry.id})`);
}

const matches = entries.filter(
  (e) => e.type === "page" && e.title.toLowerCase().includes(pattern.toLowerCase()),
);

if (matches.length === 0) {
  console.log(`No pages matching "${pattern}".`);
  process.exit(0);
}

console.log(`\nMoving ${matches.length} pages matching "${pattern}" into a subfolder...`);
const folderId = await notion.mkdir(parentId, `${pattern} (archived)`);

for (const match of matches) {
  await notion.move(match.id, folderId);
  console.log(`  Moved: ${match.title}`);
}

console.log("Done.");
