/** Removes what scanners add around a code: control characters, spaces, the AIM prefix (e.g. "]C1"),
 *  and an optional fixed prefix/suffix. */
export function cleanBarcode(raw: string, prefix = '', suffix = '') {
  let code = [...raw].filter((c) => c.charCodeAt(0) > 31 && c.charCodeAt(0) !== 127).join('').trim();
  code = code.replace(/^\][A-Za-z][0-9A-Za-z]/, '');
  if (prefix && code.startsWith(prefix)) code = code.slice(prefix.length);
  if (suffix && code.endsWith(suffix)) code = code.slice(0, -suffix.length);
  return code.trim();
}

/** Opens the printable label for a saved carton in a new tab.
 *  Returns false if the browser blocked the pop-up, so the page can show a link instead. */
export const openLabel = (cartonNo: string) =>
  window.open('/label/' + encodeURIComponent(cartonNo), '_blank') !== null;

/** Unique id (Dev 2): used for scan ids and the save request id (safe retries). */
export function makeId() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
