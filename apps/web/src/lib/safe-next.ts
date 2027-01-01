/** Lässt nach dem Login nur Ziele auf der eigenen Seite zu. */
export function safeNext(next: string | undefined): string {
  return next && /^\/(?![/\\])/.test(next) ? next : "/";
}
