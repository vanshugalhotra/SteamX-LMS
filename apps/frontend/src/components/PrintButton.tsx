import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Printer } from 'lucide-react';
import { createPortal, flushSync } from 'react-dom';
import { Button } from '@/components/ui/button';

/**
 * The report brings its own margins and repeats them on every page. They then hold whatever margins
 * are picked in the print window, and no room is left for the browser's date and address lines.
 * Browsers that can't repeat them use normal page margins.
 */
const pageStyle = (landscape: boolean) => `
  @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 18mm 14mm; }
  @supports (box-decoration-break: clone) {
    @page { margin: 0; }
    .print-report { padding: 14mm; box-decoration-break: clone; }
  }
`;

/** Opens the browser's print window, which can also save a PDF, with only `children` on the paper. */
export function PrintButton({
  fileName,
  landscape = false,
  size,
  children,
}: {
  /** Browsers suggest the page title as the name of the PDF. */
  fileName: string;
  /** For wide tables. */
  landscape?: boolean;
  size?: 'sm';
  children: ReactNode;
}) {
  const [printing, setPrinting] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  // Some phones return from print() before printing, so the report stays until this event.
  useEffect(() => {
    if (!printing) return;
    const pageTitle = document.title;
    document.title = fileName;
    const finish = () => {
      setPrinting(false);
    };
    window.addEventListener('afterprint', finish);
    return () => {
      window.removeEventListener('afterprint', finish);
      document.title = pageTitle;
    };
  }, [printing, fileName]);

  const print = async () => {
    // The report must be on the page before the browser takes its copy.
    flushSync(() => {
      setPrinting(true);
    });
    // So must its logo. Without this wait it is missing on paper.
    const images = [...(reportRef.current?.querySelectorAll('img') ?? [])];
    await Promise.allSettled(images.map((image) => image.decode()));
    window.print();
  };

  return (
    <>
      <Button type="button" variant="secondary" size={size} onClick={() => void print()}>
        <Printer aria-hidden="true" />
        Print or save PDF
      </Button>
      {printing &&
        createPortal(
          <div ref={reportRef} className="print-report bg-white px-px text-sm text-black">
            <style>{pageStyle(landscape)}</style>
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
