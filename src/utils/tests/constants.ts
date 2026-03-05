// Workspace-specific values for integration testing.
// Read from environment so tests aren't coupled to a specific workspace.
// Integration test files guard on these before they are accessed.

export const NOTION_TOKEN = process.env.NOTION_API_TOKEN!;
export const TEST_PAGE_ID = process.env.NOTION_TEST_PAGE_ID!;
