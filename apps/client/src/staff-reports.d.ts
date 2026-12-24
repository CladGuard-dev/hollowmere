/** The staff list of player reports, drawn into whatever `dialog` gives it. */
export function openStaffReports(ui: {
  dialog: (html: string, bind: () => void, wide?: boolean) => void;
  api: (method: 'GET' | 'POST', path: string, body?: unknown) => Promise<unknown>;
  myName: () => string;
  changed: (open: number) => void;
  back: () => void;
  viewPost: (threadId: number, postId: number) => void;
}): void;
