/** Tiny DOM helpers for the HTML overlay. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", html = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

export function fmt(n: number) {
  return Math.round(n).toLocaleString("en-US");
}
