/*
 * A failed database query carries the values it was given: email addresses, password hashes, tokens.
 * None of them belong in a log, so an error is cut down to what says where and why it failed.
 */
export function safeError(err: unknown): { type: string; message: string; stack: string; code?: string; cause?: string } {
  const e = (err ?? {}) as { name?: string; message?: string; stack?: string; code?: unknown; cause?: unknown };
  const cut = (text: string) => text.replace(/\n?params:[\s\S]*?(?=\n\s+at |$)/, '');
  const cause = e.cause as { message?: string; code?: unknown } | undefined;
  const code = cause?.code ?? e.code;
  return {
    type: e.name ?? 'Error',
    message: cut(String(e.message ?? err)),
    stack: cut(e.stack ?? ''),
    ...(code === undefined ? {} : { code: String(code) }),
    // the database's own one-line reason; its `detail`, which quotes row values, is left behind
    ...(cause?.message ? { cause: cause.message.replace(/"[^"]*@[^"]*"/g, '"…"') } : {}),
  };
}
