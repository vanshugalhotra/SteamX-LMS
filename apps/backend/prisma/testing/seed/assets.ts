/** Creates asset-library rows, walking each file through the DB-enforced upload states. Nothing is uploaded to S3. */
import type { AssetFileStatus, AssetType } from '../../../src/generated/prisma/client.js';
import { buildOriginalKey } from '../../../src/assets/asset-rules.js';
import { seedId, type Tx } from './support.js';

export const ASSET = {
  robotArmImage: seedId(301),
  sensorImage: seedId(302),
  buildGuidePdf: seedId(303),
  lineFollowerVideo: seedId(304),
} as const;

type FileSeed = {
  filename: string;
  sizeBytes: bigint;
  status: AssetFileStatus;
  lastError?: string;
};
type AssetSeed = {
  id: string;
  type: AssetType;
  title: string;
  archived?: boolean;
  files: FileSeed[];
};

const MIME_TYPE: Record<'IMAGE' | 'PDF' | 'VIDEO', string> = {
  IMAGE: 'image/png',
  PDF: 'application/pdf',
  VIDEO: 'video/mp4',
};

const ASSETS: (AssetSeed & { type: keyof typeof MIME_TYPE })[] = [
  {
    id: ASSET.robotArmImage,
    type: 'IMAGE',
    title: 'Robot Arm Diagram',
    files: [{ filename: 'robot-arm-diagram.png', sizeBytes: 24_000n, status: 'READY' }],
  },
  {
    id: ASSET.sensorImage,
    type: 'IMAGE',
    title: 'Sensor Placement (replacement failed)',
    files: [
      { filename: 'sensor-placement.png', sizeBytes: 26_000n, status: 'READY' },
      {
        filename: 'sensor-placement-v2.png',
        sizeBytes: 29_000n,
        status: 'FAILED',
        lastError: 'CONTENT_NOT_RECOGNIZED',
      },
    ],
  },
  {
    id: ASSET.buildGuidePdf,
    type: 'PDF',
    title: 'Robotics Build Guide',
    files: [{ filename: 'robotics-build-guide.pdf', sizeBytes: 52_000n, status: 'READY' }],
  },
  {
    id: ASSET.lineFollowerVideo,
    type: 'VIDEO',
    title: 'Line-Following Robot Demo',
    files: [{ filename: 'line-following-robot.mp4', sizeBytes: 420_000n, status: 'READY' }],
  },
  {
    id: seedId(305),
    type: 'PDF',
    title: 'Broken Handout (upload failed)',
    files: [
      {
        filename: 'broken-handout.pdf',
        sizeBytes: 19_000n,
        status: 'FAILED',
        lastError: 'CONTENT_NOT_RECOGNIZED',
      },
    ],
  },
  {
    id: seedId(306),
    type: 'VIDEO',
    title: 'Motor Tuning (processing)',
    files: [{ filename: 'motor-tuning.mp4', sizeBytes: 88_000n, status: 'PROCESSING' }],
  },
  {
    id: seedId(307),
    type: 'IMAGE',
    title: 'Wiring Photo (upload not finished)',
    files: [{ filename: 'wiring-photo.png', sizeBytes: 30_000n, status: 'UPLOADING' }],
  },
  {
    id: seedId(308),
    type: 'PDF',
    title: 'Old Parts List (archived)',
    archived: true,
    files: [{ filename: 'old-parts-list.pdf', sizeBytes: 12_000n, status: 'READY' }],
  },
];

/** The states a file passes through after UPLOADING; the DB trigger rejects any shortcut. */
function transitions(type: AssetType, target: AssetFileStatus): AssetFileStatus[] {
  switch (target) {
    case 'READY':
      return type === 'VIDEO' ? ['UPLOADED', 'PROCESSING', 'READY'] : ['UPLOADED', 'READY'];
    case 'PROCESSING':
      return ['UPLOADED', 'PROCESSING'];
    case 'UPLOADED':
    case 'FAILED':
      return [target];
    case 'UPLOADING':
      return [];
  }
}

export async function seedAssets(tx: Tx): Promise<void> {
  await tx.asset.createMany({
    data: ASSETS.map(({ id, type, title, archived }) => ({
      id,
      type,
      title,
      status: archived ? ('ARCHIVED' as const) : ('ACTIVE' as const),
    })),
  });

  let fileNumber = 311;
  for (const asset of ASSETS) {
    for (const file of asset.files) {
      const id = seedId(fileNumber++);
      await tx.assetFile.create({
        data: {
          id,
          assetId: asset.id,
          storageKey: buildOriginalKey(asset.id, id),
          originalFilename: file.filename,
          mimeType: MIME_TYPE[asset.type],
          sizeBytes: file.sizeBytes,
          // Later attempts must sort after the file they replace.
          createdAt: new Date(Date.now() + fileNumber),
        },
      });
      for (const status of transitions(asset.type, file.status)) {
        await tx.assetFile.update({
          where: { id },
          data: {
            status,
            lastError: status === 'FAILED' ? file.lastError : undefined,
            playbackKey:
              status === 'READY' && asset.type === 'VIDEO'
                ? `assets/${asset.id}/${id}/hls/index.m3u8`
                : undefined,
          },
        });
      }
    }
  }
}
