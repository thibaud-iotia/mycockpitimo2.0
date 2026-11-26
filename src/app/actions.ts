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
