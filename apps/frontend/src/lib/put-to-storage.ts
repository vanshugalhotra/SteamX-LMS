/**
 * Uploads a file to its presigned storage URL.
 *
 * Resolves when storage returns a 2xx response. Rejects with the caller's error class
 * for HTTP and network failures; HTTP failures include the response status.
 * Rejects with a `DOMException` named `AbortError` when the caller aborts.
 * Progress is reported as an integer percentage from 0 to 100.
 */
export function putToStorage(
  upload: { url: string; method: string; headers: Record<string, string> },
  file: File,
  onProgress: (percent: number) => void,
  PutError: new (message: string, status?: number) => Error,
) {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<void>((resolve, reject) => {
    xhr.open(upload.method, upload.url);
    for (const [name, value] of Object.entries(upload.headers)) {
      xhr.setRequestHeader(name, value);
    }

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
        return;
      }
      reject(new PutError('The storage service rejected the upload.', xhr.status));
    });
    xhr.addEventListener('error', () => {
      reject(new PutError('The upload was interrupted by a network or storage error.'));
    });
    xhr.addEventListener('abort', () => {
      reject(new DOMException('Upload canceled.', 'AbortError'));
    });
    xhr.send(file);
  });

  return {
    promise,
    abort: () => {
      xhr.abort();
    },
  };
}
