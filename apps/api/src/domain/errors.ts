import type { ApiError, ApiErrorCode } from "@h5-games/contract";

export interface DomainFailure {
  readonly statusCode: number;
  readonly code: ApiErrorCode;
  readonly message: string;
  readonly details?: Record<string, unknown>;
}

export type StoreResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: DomainFailure };

export function ok<T>(value: T): StoreResult<T> {
  return { ok: true, value };
}

export function fail<T = never>(error: DomainFailure): StoreResult<T> {
  return { ok: false, error };
}

export function toApiError(failure: DomainFailure): ApiError {
  if (failure.details !== undefined) {
    return {
      code: failure.code,
      message: failure.message,
      details: failure.details,
    };
  }
  return {
    code: failure.code,
    message: failure.message,
  };
}
