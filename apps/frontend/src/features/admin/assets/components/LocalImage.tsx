import { useEffect, useRef } from 'react';

/** Shows an image from the admin's computer before it is uploaded. */
export function LocalImage({
  file,
  alt,
  className,
}: {
  file: File;
  alt: string;
  className: string;
}) {
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (image.current) image.current.src = url;
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return <img ref={image} alt={alt} className={className} />;
}
