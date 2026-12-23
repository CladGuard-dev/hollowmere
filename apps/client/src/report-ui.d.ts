export function openReport(opts: { title: string; send: (body: { category: string; note: string }) => Promise<unknown> }): void;
export function closeReport(): void;
