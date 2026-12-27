/** Long enough for any browser to have taken the file, in ms. */
const RELEASE_DELAY = 60_000;

/** Saves a file under a name, as a link with `download` does (#290). */
export function wjGridDownload(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), RELEASE_DELAY);
}
