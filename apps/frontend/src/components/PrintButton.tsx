import { useEffect, useState, type ReactNode } from 'react';
import { Printer } from 'lucide-react';
import { createPortal, flushSync } from 'react-dom';
import { Button } from '@/components/ui/button';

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

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size={size}
        onClick={() => {
          // The report must be on the page before the browser takes its copy.
          flushSync(() => {
            setPrinting(true);
          });
          window.print();
        }}
      >
        <Printer aria-hidden="true" />
        Print or save PDF
      </Button>
      {printing &&
        createPortal(
          <div className="print-report bg-white text-sm text-black">
            <style>{`@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 12mm; }`}</style>
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
