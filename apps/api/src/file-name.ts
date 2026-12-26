/**
 * The name of an uploaded file as the person sees it. Browsers send it as UTF-8 and multer reads it as latin1; a Mac also
 * sends each accent as its own letter, so they are put together again.
 */
export const fileName = (file: { originalname: string }): string => Buffer.from(file.originalname, 'latin1').toString('utf8').normalize('NFC');
