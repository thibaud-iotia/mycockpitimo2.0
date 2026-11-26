import { extractPdfPages, type PdfJsLike } from './pdf';
import { isTimciCall, parseTimci } from './timci';
import { ImportFormatError, type ParsedChargeCall, type PdfPage } from './types';

export * from './types';
export { prettyLabel } from './timci';

/** Known layouts. New syndic formats are added here; the LLM fallback (photos, unknown layouts) comes later. */
const PARSERS: { name: string; detect: (p: PdfPage[]) => boolean; parse: (p: PdfPage[]) => ParsedChargeCall }[] = [
  { name: 'timci', detect: isTimciCall, parse: parseTimci },
];

export const parsePages = (pages: PdfPage[]): ParsedChargeCall => {
  const textLength = pages.reduce((s, p) => s + p.items.reduce((t, i) => t + i.str.trim().length, 0), 0);
  if (textLength < 20)
    throw new ImportFormatError("Ce PDF ne contient pas de texte (document scanné ?). La lecture des scans et des photos arrive bientôt.");
  const parser = PARSERS.find((p) => p.detect(pages));
  if (!parser) throw new ImportFormatError("Ce format d'appel de charges n'est pas encore reconnu. Envoyez-le nous pour que nous l'ajoutions.");
  return parser.parse(pages);
};

const isPdf = (file: Blob & { name?: string }) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name ?? '');

/** Read a charge call from an uploaded file, entirely on the device. */
export const readChargeCall = async (file: Blob & { name?: string }, pdfjs?: PdfJsLike): Promise<ParsedChargeCall> => {
  if (!isPdf(file)) throw new ImportFormatError('La lecture des photos arrive bientôt. Pour l’instant, importez le PDF envoyé par votre syndic.');
  let pages: PdfPage[];
  try {
    pages = await extractPdfPages(await file.arrayBuffer(), pdfjs);
  } catch (e) {
    if ((e as Error)?.name === 'PasswordException') throw new ImportFormatError('Ce PDF est protégé par un mot de passe.');
    throw new ImportFormatError('Impossible de lire ce PDF (fichier endommagé ?).');
  }
  return parsePages(pages);
};
