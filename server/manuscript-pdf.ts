import type { KotahiFile } from '@shared/schema'
import { UPLOADS_URL_PATH } from './file-storage'
import { downloadFile, manuscriptFolder } from './manuscript-images'

// Kotahi tags the PDF it makes with Paged.js (Production → Download → PDF) as
// printReadyPdf.
const newestPrintReadyPdf = (files: KotahiFile[]): KotahiFile | undefined =>
  files
    .filter(file => file.tags?.includes('printReadyPdf'))
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))[0]

/**
 * Copies a manuscript version's print-ready PDF to file storage, as its
 * images are. The copy is named after Kotahi's file id, so a PDF already copied by an
 * earlier sync isn't downloaded again, and a new one gets a new key (stored
 * files are served as immutable).
 */
export const pdfHandler = async (
  files: KotahiFile[],
  manuscriptId: string,
  currentPdfUrl: string | null,
): Promise<string | null> => {
  const pdf = newestPrintReadyPdf(files)
  if (!pdf) return null

  const key = `${manuscriptFolder(manuscriptId)}${pdf.id}.pdf`
  if (currentPdfUrl === `${UPLOADS_URL_PATH}/${key}`) return currentPdfUrl

  const url =
    pdf.storedObjects.find(object => object.type === 'original')?.url ??
    pdf.storedObjects[0]?.url

  if (!url) return currentPdfUrl

  return (await downloadFile(url, key)) ?? currentPdfUrl
}
