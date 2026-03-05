/**
 * Append a timestamped log entry to a Notion page.
 * Useful for build logs, changelogs, or activity feeds.
 *
 * Usage: NOTION_API_TOKEN=ntn_... PAGE_ID=... MESSAGE="Deployed v1.2.3" bun run examples/append-log.ts
 */
import { createClient } from "@rayhanadev/notion-fs";

const notion = createClient({ token: process.env.NOTION_API_TOKEN! });
const pageId = process.env.PAGE_ID!;
const message = process.env.MESSAGE ?? "No message provided";

const timestamp = new Date().toISOString();
const entry = `- **${timestamp}**: ${message}\n`;

await notion.append(pageId, entry);
console.log(`Appended log entry to ${pageId}`);
