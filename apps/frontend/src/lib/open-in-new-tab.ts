/**
 * Opens a link that has to be requested first. The tab opens at once, inside the click: mobile
 * browsers block `window.open` after an await. Rejects when the link can't be fetched.
 */
export async function openInNewTab(getUrl: () => Promise<string>) {
  // Without the noopener feature the handle is returned, so cut the opener link by hand.
  const tab = window.open('about:blank', '_blank');
  if (tab) tab.opener = null;
  try {
    const url = await getUrl();
    if (tab) tab.location.href = url;
    else window.open(url, '_blank', 'noopener,noreferrer');
  } catch (error) {
    tab?.close();
    throw error;
  }
}
