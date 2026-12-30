/** Page title above the upload form, in the brand colours. */
export function UploadBanner() {
  return (
    <header className="relative overflow-hidden rounded-3xl bg-teal-500 p-6 text-neutral-900 sm:pr-48">
      <span
        aria-hidden="true"
        className="absolute -top-12 -right-8 size-40 rounded-full bg-coral-500 max-sm:hidden"
      />
      <span
        aria-hidden="true"
        className="absolute right-24 -bottom-5 size-16 rounded-full bg-yellow-500 max-sm:hidden"
      />
      <h1 className="relative text-2xl font-semibold">Upload asset</h1>
      <p className="relative mt-1 text-sm">
        Add an image, PDF or video to the library, then use it in any lesson.
      </p>
    </header>
  );
}
