export function nodeAddressFromFileName(fileName: string): string {
  const base = fileName.replace(/\.(log|json)$/i, "");
  const idx = base.indexOf("__");
  if (idx === -1) return base;
  const tail = base.slice(idx + 2);
  return tail.replace(/_(\d+)$/, ":$1");
}
