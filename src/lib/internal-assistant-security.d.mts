export function isAuthorized(headers: Headers, expected?: string): boolean;
export function readBoundedBody(request: Request, maxBytes?: number): Promise<string | null>;
export function parseAssistantQuery(rawBody: string): { query: string } | null;
