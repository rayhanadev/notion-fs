/**
 * Write Markdown content to a Notion page, replacing all existing content.
 *
 * Usage: NOTION_API_TOKEN=ntn_... PAGE_ID=... bun run examples/write-page.ts
 */
import { createClient } from "@rayhanadev/notion-fs";

const notion = createClient({ token: process.env.NOTION_API_TOKEN! });
const pageId = process.env.PAGE_ID!;

await notion.write(
  pageId,
  `# Meeting Notes

## Attendees

- Alice
- Bob

## Action Items

1. Review the proposal
2. Schedule follow-up meeting

---

> This page was generated programmatically.
`,
);

console.log("Page written successfully.");
