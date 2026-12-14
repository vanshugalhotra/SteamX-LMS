import { getSignedCookies } from '@aws-sdk/cloudfront-signer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions } from 'express';
import type { Env } from '../config/env.schema.js';
import { MEDIA_COOKIE_TTL_SECONDS } from '../config/app-constants.js';

type CloudFrontCookieName = 'CloudFront-Policy' | 'CloudFront-Signature' | 'CloudFront-Key-Pair-Id';

export interface SignedMediaCookie {
  name: CloudFrontCookieName;
  value: string;
  options: CookieOptions;
}

export interface SignedMediaCookies {
  cookies: SignedMediaCookie[];
  expiresAt: Date;
}

interface MediaCookiePolicy {
  Statement: Array<{
    Resource: string;
    Condition: { DateLessThan: { 'AWS:EpochTime': number } };
  }>;
}

/** Signs the HLS viewer path into short-lived CloudFront cookies. */
@Injectable()
export class MediaCookieSigner {
  constructor(private readonly config: ConfigService<Env, true>) {}

  sign(assetId: string, fileId: string): SignedMediaCookies {
    const media = this.config.get('mediaPlayback', { infer: true });
    const expiresAtSeconds = Math.floor(Date.now() / 1_000) + MEDIA_COOKIE_TTL_SECONDS;
    const policy = this.buildPolicy(
      `${media.baseUrl}/media/${assetId}/${fileId}/hls/*`,
      expiresAtSeconds,
    );
    const signed = getSignedCookies({
      keyPairId: media.keyPairId,
      privateKey: media.privateKey,
      policy: JSON.stringify(policy),
    });
    const path = `/media/${assetId}/${fileId}/hls/`;

    return {
      expiresAt: new Date(expiresAtSeconds * 1_000),
      cookies: [
        this.cookie('CloudFront-Policy', signed['CloudFront-Policy'], path),
        this.cookie('CloudFront-Signature', signed['CloudFront-Signature'], path),
        this.cookie('CloudFront-Key-Pair-Id', signed['CloudFront-Key-Pair-Id'], path),
      ],
    };
  }

  private buildPolicy(resource: string, expiresAtSeconds: number): MediaCookiePolicy {
    // This original-viewer-URL Resource form is verified by the staging media smoke test.
    return {
      Statement: [
        {
          Resource: resource,
          Condition: { DateLessThan: { 'AWS:EpochTime': expiresAtSeconds } },
        },
      ],
    };
  }

  private cookie(
    name: CloudFrontCookieName,
    value: string | undefined,
    path: string,
  ): SignedMediaCookie {
    if (!value) {
      throw new Error(`CloudFront signer did not return ${name}.`);
    }

    // The CloudFront policy enforces expiry; these remain session cookies in the browser.
    return {
      name,
      value,
      options: { httpOnly: true, secure: true, sameSite: 'lax', path },
    };
  }
}
