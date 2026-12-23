/** Player reports: the one-tap reasons and the limits, shared by the server and the report dialog. */
export const REPORT_REASONS = [
  { id: 'abuse', label: 'Abusive language' },
  { id: 'harassment', label: 'Harassment or threats' },
  { id: 'hate', label: 'Hate speech' },
  { id: 'cheating', label: 'Cheating or bug abuse' },
  { id: 'spam', label: 'Spam or scams' },
  { id: 'name', label: 'Offensive name' },
  { id: 'other', label: 'Something else' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['id'];
export const REPORT_NOTE_MAX = 200;
/** A typed reason (/report) must be this long. */
export const REPORT_TEXT_MIN = 3;
export const REPORT_TEXT_MAX = 200;
