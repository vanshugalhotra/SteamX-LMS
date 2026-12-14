import { applyDecorators } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiInternalServerErrorResponse,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

export function ApiProtectedController(): ClassDecorator {
  return applyDecorators(
    ApiCookieAuth('cookieAuth'),
    ApiUnauthorizedResponse({ description: 'Session is invalid or missing.' }),
    ApiTooManyRequestsResponse({ description: 'Too many requests.' }),
    ApiInternalServerErrorResponse({ description: 'An unexpected server error occurred.' }),
  );
}
