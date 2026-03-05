/**
 * Read a Notion page as Markdown.
 *
 * Usage: NOTION_API_TOKEN=ntn_... PAGE_ID=... bun run examples/read-page.ts
 */
import { createClient } from "@rayhanadev/notion-fs";

const notion = createClient({ token: process.env.NOTION_API_TOKEN! });
const pageId = process.env.PAGE_ID!;

const markdown = await notion.read(pageId);
console.log(markdown);
