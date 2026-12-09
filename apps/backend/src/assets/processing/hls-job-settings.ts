import type { CreateJobCommandInput } from '@aws-sdk/client-mediaconvert';
import { VIDEO_RENDITION_PRESETS } from '../../config/video-presets.js';
import type { VideoRenditionHeight } from '../../config/video-presets.js';

export interface HlsJobSettingsInput {
  inputUri: string;
  outputUri: string;
  segmentSeconds: number;
  renditions: readonly VideoRenditionHeight[];
}

/** Builds one flat HLS group with bounded H.264 renditions and AAC audio. */
export function buildHlsJobSettings(
  input: HlsJobSettingsInput,
): NonNullable<CreateJobCommandInput['Settings']> {
  // Inputs may contain no audio; the default selector lets MediaConvert handle that case.
  return {
    Inputs: [
      {
        FileInput: input.inputUri,
        AudioSelectors: {
          'Audio Selector 1': { DefaultSelection: 'DEFAULT' },
        },
      },
    ],
    OutputGroups: [
      {
        OutputGroupSettings: {
          Type: 'HLS_GROUP_SETTINGS',
          HlsGroupSettings: {
            Destination: `${input.outputUri}/hls/index`,
            MinSegmentLength: 0,
            SegmentLength: input.segmentSeconds,
          },
        },
        Outputs: input.renditions.map((height) => ({
          NameModifier: `_${height}p`,
          ContainerSettings: { Container: 'M3U8', M3u8Settings: {} },
          VideoDescription: {
            Height: height,
            CodecSettings: {
              Codec: 'H_264',
              H264Settings: {
                RateControlMode: 'QVBR',
                MaxBitrate: VIDEO_RENDITION_PRESETS[height].maxBitrate,
                QvbrSettings: { QvbrQualityLevel: 7 },
                FramerateControl: 'SPECIFIED',
                FramerateNumerator: 30,
                FramerateDenominator: 1,
              },
            },
          },
          AudioDescriptions: [
            {
              AudioSourceName: 'Audio Selector 1',
              CodecSettings: {
                Codec: 'AAC',
                AacSettings: {
                  Bitrate: 96_000,
                  CodingMode: 'CODING_MODE_2_0',
                  RateControlMode: 'CBR',
                  SampleRate: 48_000,
                },
              },
            },
          ],
        })),
      },
    ],
  };
}
