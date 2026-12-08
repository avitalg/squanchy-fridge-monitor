import { useEffect } from 'react';

const SITE = 'Squanchy Bakery';

/** A single-page app never reloads, so the tab and a screen reader only learn the page from this. */
export function usePageTitle(page: string) {
  useEffect(() => {
    document.title = `${page} · ${SITE}`;
  }, [page]);
}
