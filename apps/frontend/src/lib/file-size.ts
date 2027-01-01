const KB = 1024;
const MB = 1024 * KB;
const GB = 1024 * MB;

/** "900 B", "10 MB", "1.5 GB". Divides by 1024, like the upload limits. */
export function formatFileSize(sizeBytes: number | null): string {
  if (sizeBytes === null) return 'Size unavailable';
  if (sizeBytes < KB) return `${String(sizeBytes)} B`;
  if (sizeBytes < MB) return `${String(Math.round(sizeBytes / KB))} KB`;
  if (sizeBytes < GB) return `${String(Number((sizeBytes / MB).toFixed(1)))} MB`;
  return `${String(Number((sizeBytes / GB).toFixed(1)))} GB`;
}
