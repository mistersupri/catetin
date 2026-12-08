export type ErrorCode = 'VALIDATION' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'UNAVAILABLE';

/** Business-rule failure. The HTTP layer maps `code` to a status. */
export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

export const validation = (m: string) => new DomainError('VALIDATION', m);
export const notFound = (m: string) => new DomainError('NOT_FOUND', m);
export const forbidden = (m: string) => new DomainError('FORBIDDEN', m);
export const conflict = (m: string) => new DomainError('CONFLICT', m);
export const unauthorized = (m: string) => new DomainError('UNAUTHORIZED', m);
export const unavailable = (m: string) => new DomainError('UNAVAILABLE', m);
