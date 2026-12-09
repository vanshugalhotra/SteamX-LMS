import { execFileSync } from 'node:child_process';
import { createPrivateKey, randomUUID, sign } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request as httpsRequest } from 'node:https';
import { loadInfraEnv } from '../lib/load-env.js';
import { stagingConfig } from '../lib/environments/staging.js';
import { foundationStackName } from '../lib/naming.js';

loadInfraEnv();

interface StackOutput {
  OutputKey?: string;
  OutputValue?: string;
}

interface PutObjectResult {
  VersionId?: string;
}

interface HttpResponse {
  statusCode: number;
  body: string;
  headers: Record<string, string | string[] | undefined>;
}

interface SmokeCheck {
  name: string;
  passed: boolean;
  detail: string;
}

interface CreatedObject {
  key: string;
  versionId?: string;
}

const hlsBody = 'steamx protected media smoke hls';
const assetBHlsBody = 'steamx protected media smoke hls asset b';
const originalBody = 'steamx protected media smoke original';
const cookieAttributes = 'Path=/media/; Secure; HttpOnly; SameSite=Lax; host-only';
const checks: SmokeCheck[] = [];
const createdObjects: CreatedObject[] = [];
const cleanupErrors: string[] = [];
let tempDirectory: string | undefined;
let mediaBucketName: string | undefined;

function aws(args: string[]): string {
  try {
    return execFileSync('aws', [...args, '--region', stagingConfig.region], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    }).trim();
  } catch {
    throw new Error(`AWS CLI command failed: aws ${args.slice(0, 2).join(' ')}.`);
  }
}

function outputValue(outputs: StackOutput[], name: string): string {
  const value = outputs.find((output) => output.OutputKey === name)?.OutputValue;
  if (!value) {
    throw new Error(`Foundation stack is missing the ${name} output.`);
  }
  return value;
}

function urlSafeBase64(value: Buffer): string {
  return value.toString('base64').replace(/\+/g, '-').replace(/=/g, '_').replace(/\//g, '~');
}

function signedCookies(
  resource: string,
  expiresAt: number,
  privateKey: ReturnType<typeof createPrivateKey>,
  publicKeyId: string,
): string {
  const policy = JSON.stringify({
    Statement: [
      {
        Resource: resource,
        Condition: { DateLessThan: { 'AWS:EpochTime': expiresAt } },
      },
    ],
  });
  const signature = sign('RSA-SHA1', Buffer.from(policy), privateKey);
  return [
    `CloudFront-Policy=${urlSafeBase64(Buffer.from(policy))}`,
    `CloudFront-Signature=${urlSafeBase64(signature)}`,
    `CloudFront-Key-Pair-Id=${publicKeyId}`,
  ].join('; ');
}

function requestHttps(hostname: string, path: string, cookie?: string): Promise<HttpResponse> {
  return new Promise((resolve, reject) => {
    const request = httpsRequest(
      {
        hostname,
        method: 'GET',
        path,
        headers: cookie ? { Cookie: cookie } : {},
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          const headers: Record<string, string | string[] | undefined> = {};
          for (const [name, value] of Object.entries(response.headers)) {
            headers[name] = value;
          }
          resolve({
            statusCode: response.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf8'),
            headers,
          });
        });
      },
    );
    request.setTimeout(15_000, () => request.destroy(new Error('HTTPS request timed out.')));
    request.on('error', reject);
    request.end();
  });
}

function addCheck(name: string, passed: boolean, detail: string): void {
  checks.push({ name, passed, detail });
}

async function putObject(
  bucket: string,
  key: string,
  body: string,
  contentType: string,
  fileName: string,
): Promise<void> {
  if (!tempDirectory) {
    throw new Error('Temporary smoke directory was not initialized.');
  }
  const bodyPath = join(tempDirectory, fileName);
  await writeFile(bodyPath, body, 'utf8');
  const result = JSON.parse(
    aws([
      's3api',
      'put-object',
      '--bucket',
      bucket,
      '--key',
      key,
      '--body',
      bodyPath,
      '--content-type',
      contentType,
      '--output',
      'json',
    ]),
  ) as PutObjectResult;
  createdObjects.push({ key, versionId: result.VersionId });
}

async function runSmoke(): Promise<void> {
  const stackName = foundationStackName(stagingConfig.envName);
  const stack = JSON.parse(
    aws([
      'cloudformation',
      'describe-stacks',
      '--stack-name',
      stackName,
      '--query',
      'Stacks[0]',
      '--output',
      'json',
    ]),
  ) as { Outputs?: StackOutput[] };
  const outputs = stack.Outputs ?? [];
  const bucket = outputValue(outputs, 'MediaBucketName');
  mediaBucketName = bucket;
  const appUrl = outputValue(outputs, 'AppUrl');
  const publicKeyId = outputValue(outputs, 'MediaSigningPublicKeyId');
  const hostname = new URL(appUrl).hostname;
  const secret = aws([
    'secretsmanager',
    'get-secret-value',
    '--secret-id',
    stagingConfig.mediaSigningPrivateKeySecretName,
    '--query',
    'SecretString',
    '--output',
    'text',
  ]);
  const privateKey = createPrivateKey(secret);
  const testAssetId = randomUUID();
  const assetBId = randomUUID();
  const testFileId = randomUUID();
  const assetBFileId = randomUUID();
  const testKey = `assets/${testAssetId}/${testFileId}/hls/test.m3u8`;
  const originalKey = `assets/${testAssetId}/${testFileId}/original/test.bin`;
  const assetBKey = `assets/${assetBId}/${assetBFileId}/hls/test.m3u8`;
  const testPath = `/media/${testAssetId}/${testFileId}/hls/test.m3u8`;
  const assetBPath = `/media/${assetBId}/${assetBFileId}/hls/test.m3u8`;
  const originalPath = `/media/${testAssetId}/${testFileId}/original/test.bin`;
  const expiresAt = Math.floor(Date.now() / 1000) + 600;

  tempDirectory = await mkdtemp(join(tmpdir(), 'steamx-media-smoke-'));
  await putObject(bucket, testKey, hlsBody, 'application/vnd.apple.mpegurl', 'hls-a.m3u8');
  await putObject(bucket, originalKey, originalBody, 'application/octet-stream', 'original.bin');
  await putObject(bucket, assetBKey, assetBHlsBody, 'application/vnd.apple.mpegurl', 'hls-b.m3u8');

  const broadCookie = signedCookies(`https://${hostname}/*`, expiresAt, privateKey, publicKeyId);
  const noCookieMalformedPath = await requestHttps(
    hostname,
    `/media/${testAssetId}/${testFileId}/HLS/test.m3u8`,
  );

  const s3Host = `${bucket}.s3.${stagingConfig.region}.amazonaws.com`;
  const directS3 = await requestHttps(s3Host, `/${testKey}`);
  addCheck('Direct S3 URL is private', directS3.statusCode === 403, `HTTP ${directS3.statusCode}`);

  const unsignedBeforeWarm = await requestHttps(hostname, testPath);
  addCheck(
    'Unsigned CloudFront request is denied',
    unsignedBeforeWarm.statusCode === 403,
    `HTTP ${unsignedBeforeWarm.statusCode}`,
  );

  const viewerResourceB = `https://${hostname}${assetBPath.slice(0, assetBPath.lastIndexOf('/') + 1)}*`;
  const rewrittenResourceB = `https://${hostname}${assetBPath.slice('/media'.length)}`;
  const rewrittenWildcardB = `${rewrittenResourceB.slice(0, rewrittenResourceB.lastIndexOf('/') + 1)}*`;
  let resourcePatternForm = 'viewer URL';
  let probeCookie = signedCookies(viewerResourceB, expiresAt, privateKey, publicKeyId);
  let policyProbeResponse = await requestHttps(hostname, assetBPath, probeCookie);

  if (policyProbeResponse.statusCode !== 200) {
    resourcePatternForm = 'rewritten URI';
    probeCookie = signedCookies(rewrittenWildcardB, expiresAt, privateKey, publicKeyId);
    policyProbeResponse = await requestHttps(hostname, assetBPath, probeCookie);
  }

  const resourcePattern =
    resourcePatternForm === 'viewer URL'
      ? `https://${hostname}/media/${testAssetId}/${testFileId}/hls/*`
      : `https://${hostname}/${testAssetId}/${testFileId}/hls/*`;
  const policyVerified =
    policyProbeResponse.statusCode === 200 && policyProbeResponse.body === assetBHlsBody;
  addCheck(
    'Signed-cookie Resource path ordering',
    policyVerified,
    policyVerified
      ? `Resource matches the ${resourcePatternForm}: ${resourcePattern}`
      : `Neither viewer nor rewritten Resource matched (HTTP ${policyProbeResponse.statusCode})`,
  );

  const validCookie = signedCookies(resourcePattern, expiresAt, privateKey, publicKeyId);
  const signedResponse = await requestHttps(hostname, testPath, validCookie);
  const validContent = signedResponse.statusCode === 200 && signedResponse.body === hlsBody;
  addCheck(
    'Valid cookie serves HLS content',
    validContent,
    `HTTP ${signedResponse.statusCode}; content ${signedResponse.body === hlsBody ? 'matches' : 'differs'}`,
  );

  const unsignedAfterWarm = await requestHttps(hostname, testPath);
  addCheck(
    'Unsigned request stays denied after cache warm',
    unsignedAfterWarm.statusCode === 403,
    `HTTP ${unsignedAfterWarm.statusCode}`,
  );

  const broadOriginal = await requestHttps(hostname, originalPath, broadCookie);
  addCheck(
    'Original object is blocked by the path function',
    broadOriginal.statusCode === 403 && broadOriginal.headers['x-media-path-rejected'] === 'true',
    `HTTP ${broadOriginal.statusCode}; function marker ${
      broadOriginal.headers['x-media-path-rejected'] === 'true' ? 'present' : 'absent'
    }`,
  );
  const unauthenticatedFunctionMarker =
    noCookieMalformedPath.headers['x-media-path-rejected'] === 'true';
  const authenticatedFunctionMarker = broadOriginal.headers['x-media-path-rejected'] === 'true';
  const functionOrderObserved =
    noCookieMalformedPath.statusCode === 403 &&
    broadOriginal.statusCode === 403 &&
    (unauthenticatedFunctionMarker || authenticatedFunctionMarker);
  const functionOrder = unauthenticatedFunctionMarker
    ? 'viewer-request function runs before signature validation'
    : 'signature validation runs before the viewer-request function';
  addCheck(
    'Function/signature validation order',
    functionOrderObserved,
    functionOrderObserved
      ? `${functionOrder}; unsigned malformed marker ${
          unauthenticatedFunctionMarker ? 'present' : 'absent'
        }, valid-cookie disallowed-path marker ${
          authenticatedFunctionMarker ? 'present' : 'absent'
        }`
      : `Could not establish ordering; unsigned malformed HTTP ${noCookieMalformedPath.statusCode}, valid-cookie disallowed path HTTP ${broadOriginal.statusCode}`,
  );

  const assetACookie = signedCookies(resourcePattern, expiresAt, privateKey, publicKeyId);
  const crossAsset = await requestHttps(hostname, assetBPath, assetACookie);
  addCheck(
    'Asset A cookie cannot read asset B',
    crossAsset.statusCode === 403,
    `HTTP ${crossAsset.statusCode}`,
  );

  const expiredCookie = signedCookies(
    `https://${hostname}/*`,
    Math.floor(Date.now() / 1000) - 60,
    privateKey,
    publicKeyId,
  );
  const expired = await requestHttps(hostname, testPath, expiredCookie);
  addCheck('Expired cookie is denied', expired.statusCode === 403, `HTTP ${expired.statusCode}`);

  const malformedPaths = [
    {
      name: 'Path traversal',
      path: `/media/${testAssetId}/${testFileId}/hls/../original/test.bin`,
    },
    {
      name: 'Double slash',
      path: `/media//${testAssetId}/${testFileId}/hls/test.m3u8`,
    },
    {
      name: 'Encoded slash',
      path: `/media/${testAssetId}/${testFileId}/hls%2ftest.m3u8`,
    },
    {
      name: 'Wrong HLS case',
      path: `/media/${testAssetId}/${testFileId}/HLS/test.m3u8`,
    },
    {
      name: 'Wrong media case',
      path: `/Media/${testAssetId}/${testFileId}/hls/test.m3u8`,
    },
  ];
  const malformedResponses = await Promise.all(
    malformedPaths.map(({ path }) => requestHttps(hostname, path, broadCookie)),
  );
  const allMalformedDenied = malformedResponses.every((response) => response.statusCode === 403);
  addCheck(
    'Malformed paths are denied',
    allMalformedDenied,
    malformedPaths
      .map(({ name }, index) => `${name}: HTTP ${malformedResponses[index]?.statusCode ?? 0}`)
      .join('; '),
  );

  process.stdout.write('\nCookie names and Set-Cookie attributes for INFRA-13:\n');
  process.stdout.write('  CloudFront-Policy\n  CloudFront-Signature\n  CloudFront-Key-Pair-Id\n');
  process.stdout.write(`  ${cookieAttributes}\n`);
}

async function cleanUp(): Promise<void> {
  for (const object of createdObjects) {
    if (!mediaBucketName) {
      cleanupErrors.push(`Could not determine the bucket to remove ${object.key}.`);
      continue;
    }
    try {
      const args = ['s3api', 'delete-object', '--bucket', mediaBucketName, '--key', object.key];
      if (object.versionId) {
        args.push('--version-id', object.versionId);
      }
      args.push('--output', 'json');
      aws(args);
    } catch {
      cleanupErrors.push(`Could not remove test object ${object.key}.`);
    }
  }
  if (tempDirectory) {
    try {
      await rm(tempDirectory, { recursive: true, force: true });
    } catch {
      cleanupErrors.push('Could not remove the temporary smoke files.');
    }
  }
}

function printResults(): void {
  process.stdout.write('\nCloudFront protected media smoke results\n');
  process.stdout.write('| Check | Result | Details |\n| --- | --- | --- |\n');
  for (const check of checks) {
    process.stdout.write(
      `| ${check.name} | ${check.passed ? 'PASS' : 'FAIL'} | ${check.detail} |\n`,
    );
  }
  for (const error of cleanupErrors) {
    process.stdout.write(`| Cleanup | FAIL | ${error} |\n`);
  }
}

async function main(): Promise<void> {
  try {
    await runSmoke();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown smoke failure.';
    addCheck('Smoke setup and execution', false, message);
  } finally {
    await cleanUp();
    printResults();
  }

  if (checks.some((check) => !check.passed) || cleanupErrors.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `Protected media smoke failed unexpectedly: ${
      error instanceof Error ? error.message : 'Unknown error'
    }\n`,
  );
  process.exitCode = 1;
});
