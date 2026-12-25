import { createContext, use, useState, type ReactNode } from 'react';
import { createMemoryRouter, RouterProvider, type InitialEntry } from 'react-router';

const RouteChildren = createContext<ReactNode>(null);

function RouteOutlet() {
  return use(RouteChildren);
}

/** MemoryRouter for components that need a data router, e.g. anything with UnsavedChangesGuard. */
export function TestRouter({
  initialEntries,
  children,
}: {
  initialEntries?: InitialEntry[];
  children?: ReactNode;
}) {
  const [router] = useState(() =>
    createMemoryRouter([{ path: '*', element: <RouteOutlet /> }], { initialEntries }),
  );
  return (
    <RouteChildren value={children}>
      <RouterProvider router={router} />
    </RouteChildren>
  );
}
