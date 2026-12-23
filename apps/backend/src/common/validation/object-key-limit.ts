/**
 * Rejects JSON bodies in which one object has far more keys than any DTO.
 * class-transformer compares every key of an object with all its other keys, so a 1 MB object with
 * 100,000 keys blocks the event loop for seconds. Runs right after the JSON parser, before guards.
 */
import { BadRequestException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { API_ERROR } from '../errors/api-errors.js';

export const MAX_KEYS_PER_OBJECT = 200;

export function rejectWideObjects(request: Request, _response: Response, next: NextFunction): void {
  if (hasWideObject(request.body)) {
    next(
      new BadRequestException({
        ...API_ERROR.VALIDATION_ERROR,
        details: [{ field: 'body', errors: ['An object in the request has too many fields.'] }],
      }),
    );
    return;
  }
  next();
}

/** Walks with its own stack: a deeply nested body would overflow the call stack. */
export function hasWideObject(body: unknown): boolean {
  const pending: unknown[] = [body];
  while (pending.length > 0) {
    const value = pending.pop();
    if (typeof value !== 'object' || value === null) {
      continue;
    }
    const children: unknown[] = Array.isArray(value) ? value : Object.values(value);
    if (!Array.isArray(value) && children.length > MAX_KEYS_PER_OBJECT) {
      return true;
    }
    for (const child of children) {
      if (typeof child === 'object' && child !== null) {
        pending.push(child);
      }
    }
  }
  return false;
}
