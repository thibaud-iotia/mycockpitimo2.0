/** Platform-aware side effects (PDF export, file download, clipboard). */

/** Export the printable view as PDF: native save dialog in Electron, browser print dialog elsewhere. */
export async function exportPdf(fileName: string): Promise<'saved' | 'printed' | 'cancelled'> {
  if (window.mycockpit?.printToPDF) {
    const path = await window.mycockpit.printToPDF(fileName);
    return path ? 'saved' : 'cancelled';
  }
  window.print();
  return 'printed';
}

export function downloadJson(fileName: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function downloadUrl(url: string, fileName: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Open a document: a signed URL opens in a new tab (the default browser under Electron); a file kept on the
 * device opens in the browser's PDF viewer, or is saved (Electron, blocked pop-up).
 */
export function openFile(file: Blob | string, fileName: string) {
  if (typeof file === 'string') {
    window.open(file, '_blank', 'noopener');
    return;
  }
  const url = URL.createObjectURL(file);
  const viewer = window.mycockpit?.isDesktop ? null : window.open(url, '_blank');
  if (!viewer) downloadUrl(url, fileName);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
