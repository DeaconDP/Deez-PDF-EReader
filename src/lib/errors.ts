import { t, type MessageKey } from '../i18n/index.ts';

export const ErrorCodes = {
  LCH_001: 'ERR-LCH-001',
  LCH_002: 'ERR-LCH-002',
  LIB_001: 'ERR-LIB-001',
  LIB_002: 'ERR-LIB-002',
  LIB_003: 'ERR-LIB-003',
  LIB_004: 'ERR-LIB-004',
  LKP_001: 'ERR-LKP-001',
  LKP_002: 'ERR-LKP-002',
  LKP_003: 'ERR-LKP-003',
  PDF_001: 'ERR-PDF-001',
  PDF_002: 'ERR-PDF-002',
  PDF_003: 'ERR-PDF-003',
  DB_001: 'ERR-DB-001',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

const messages: Record<ErrorCode, string> = {
  'ERR-LCH-001': 'Node.js is not installed. Download from https://nodejs.org',
  'ERR-LCH-002': 'Failed to bind to a network port',
  'ERR-LIB-001': 'Failed to read PDF file',
  'ERR-LIB-002': 'Folder picker is not supported in this browser',
  'ERR-LIB-003': 'Failed to download PDF from URL',
  'ERR-LIB-004': 'Save location picker is not supported in this browser',
  'ERR-LKP-001': 'PDF lookup search failed',
  'ERR-LKP-002': 'No PDFs found for that search',
  'ERR-LKP-003': 'Failed to load PDF preview',
  'ERR-PDF-001': 'Failed to load or parse PDF',
  'ERR-PDF-002': 'Failed to render PDF page',
  'ERR-PDF-003': 'Stored PDF data is unreadable',
  'ERR-DB-001': 'Failed to save data to local storage',
};

export type AppErrorOptions = {
  /**
   * The file itself is the problem (e.g. pdf.js says it is damaged or
   * password-protected), so trying again can't help. Defaults to false.
   */
  permanent?: boolean;
};

export class AppError extends Error {
  code: ErrorCode;
  permanent: boolean;

  constructor(code: ErrorCode, detail?: string, options?: AppErrorOptions) {
    const base = messages[code];
    super(detail ? `${base}: ${detail}` : base);
    this.code = code;
    this.name = 'AppError';
    this.permanent = Boolean(options?.permanent);
  }
}

export function formatError(err: unknown): string {
  if (err instanceof AppError) {
    return `[${err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return String(err);
}

/**
 * Plain-language messages for people, translated (see src/i18n). Error codes
 * and raw details stay in the log (`formatError`) and in the debug panel;
 * screens and toasts use these.
 */
const friendlyMessages: Record<ErrorCode, MessageKey> = {
  'ERR-LCH-001': 'error.LCH_001',
  'ERR-LCH-002': 'error.LCH_002',
  'ERR-LIB-001': 'error.LIB_001',
  'ERR-LIB-002': 'error.LIB_002',
  'ERR-LIB-003': 'error.LIB_003',
  'ERR-LIB-004': 'error.LIB_004',
  'ERR-LKP-001': 'error.LKP_001',
  'ERR-LKP-002': 'error.LKP_002',
  'ERR-LKP-003': 'error.LKP_003',
  'ERR-PDF-001': 'error.PDF_001',
  'ERR-PDF-002': 'error.PDF_002',
  'ERR-PDF-003': 'error.PDF_003',
  'ERR-DB-001': 'error.DB_001',
};

/** Specific validation messages that are already friendly, keyed by AppError detail. */
const friendlyDetails: Record<string, MessageKey> = {
  'name cannot be empty': 'error.nameEmpty',
  'Save cancelled': 'error.saveCancelled',
  'URL is required': 'error.urlRequired',
  'Invalid URL': 'error.invalidUrl',
  'Only http and https URLs are supported': 'error.invalidUrl',
};

/** The technical detail after the base message, e.g. "HTTP 401" for ERR-LIB-003. */
export function errorDetailOf(err: unknown): string {
  if (!(err instanceof AppError)) return '';
  return err.message.slice(messages[err.code].length).replace(/^:\s*/, '');
}

function friendlyDownloadError(detail: string): string | undefined {
  const status = /^HTTP (\d{3})/.exec(detail)?.[1];
  if (status === '401' || status === '403') return t('error.private');
  if (status === '404') return t('error.notFound');
  if (status) return t('error.httpStatus', { status });
  if (/not a (valid )?PDF/i.test(detail)) return t(friendlyMessages['ERR-LIB-003']);
  if (friendlyDetails[detail]) return undefined;
  return t('error.unreachable');
}

export function friendlyError(err: unknown): string {
  if (err instanceof AppError) {
    const detail = errorDetailOf(err);
    // A load that failed for a passing reason (memory, worker) isn't "damaged".
    if (err.code === 'ERR-PDF-001' && !err.permanent) return t('error.pdfRetry');
    if (err.code === 'ERR-LIB-003') {
      const download = friendlyDownloadError(detail);
      if (download) return download;
    }
    return t(friendlyDetails[detail] ?? friendlyMessages[err.code]);
  }
  return t('error.generic');
}

export function errorCodeOf(err: unknown): ErrorCode | undefined {
  return err instanceof AppError ? err.code : undefined;
}

/** Escape text for HTML content *and* quoted attribute values. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
