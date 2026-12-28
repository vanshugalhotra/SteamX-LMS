/** Generous for a slow network: any progress starts the wait again. */
const STALL_TIMEOUT_MS = 60_000;

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/**
 * Uploads a file to its presigned storage URL.
 *
 * Resolves when storage returns a 2xx response. Rejects with the caller's error class
 * for HTTP and network failures; HTTP failures include the response status. An upload that makes
 * no progress for a minute counts as a network failure.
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
  let stallTimer: number | undefined;
  const promise = new Promise<void>((resolve, reject) => {
    const waitForProgress = () => {
      window.clearTimeout(stallTimer);
      stallTimer = window.setTimeout(() => {
        reject(new PutError('The upload stopped making progress.'));
        xhr.abort();
      }, STALL_TIMEOUT_MS);
    };
    xhr.open(upload.method, upload.url);
    for (const [name, value] of Object.entries(upload.headers)) {
      xhr.setRequestHeader(name, value);
    }

    xhr.upload.addEventListener('progress', (event) => {
      waitForProgress();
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
    xhr.addEventListener('loadend', () => {
      window.clearTimeout(stallTimer);
    });
    waitForProgress();
    xhr.send(file);
  });

  return {
    promise,
    abort: () => {
      xhr.abort();
    },
  };
}
