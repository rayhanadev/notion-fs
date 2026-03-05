/**
 * Recursively backup an entire page tree as Markdown files on disk.
 *
 * Usage: NOTION_API_TOKEN=ntn_... ROOT_ID=... bun run examples/backup-page-tree.ts
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@rayhanadev/notion-fs";
import type { TreeNode } from "@rayhanadev/notion-fs";

const notion = createClient({ token: process.env.NOTION_API_TOKEN! });
const rootId = process.env.ROOT_ID!;
const outDir = process.env.OUT_DIR ?? "./backup";

const sanitize = (name: string): string => name.replace(/[/\\?%*:|"<>]/g, "-").slice(0, 100);

async function backupNode(node: TreeNode, dir: string): Promise<number> {
  await mkdir(dir, { recursive: true });

  const markdown = await notion.read(node.id);
  const filename = `${sanitize(node.title || "Untitled")}.md`;
  await writeFile(join(dir, filename), markdown);

  let count = 1;
  for (const child of node.children) {
    count += await backupNode(child, join(dir, sanitize(child.title || "Untitled")));
  }
  return count;
}

console.log("Walking page tree...");
const tree = await notion.walk(rootId);

console.log(`Found ${tree.children.length} top-level children. Backing up...`);
const total = await backupNode(tree, outDir);
console.log(`Backed up ${total} pages to ${outDir}`);
