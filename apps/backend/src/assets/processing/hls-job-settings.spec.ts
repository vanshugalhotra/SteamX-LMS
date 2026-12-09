import { buildHlsJobSettings } from './hls-job-settings.js';

describe('buildHlsJobSettings', () => {
  it('creates the configured flat HLS group with bounded rendition settings', () => {
    const settings = buildHlsJobSettings({
      inputUri: 's3://media/assets/asset-id/file-id/original',
      outputUri: 's3://media/assets/asset-id/file-id',
      segmentSeconds: 8,
      renditions: [720, 480],
    });

    expect(settings.Inputs).toMatchObject([
      {
        FileInput: 's3://media/assets/asset-id/file-id/original',
        AudioSelectors: { 'Audio Selector 1': { DefaultSelection: 'DEFAULT' } },
      },
    ]);
    expect(settings.OutputGroups).toHaveLength(1);
    expect(settings.OutputGroups?.[0]?.OutputGroupSettings).toMatchObject({
      Type: 'HLS_GROUP_SETTINGS',
      HlsGroupSettings: {
        Destination: 's3://media/assets/asset-id/file-id/hls/index',
        MinSegmentLength: 0,
        SegmentLength: 8,
      },
    });

    const outputs = settings.OutputGroups?.[0]?.Outputs ?? [];
    expect(outputs).toHaveLength(2);
    expect(outputs.map(({ NameModifier }) => NameModifier)).toEqual(['_720p', '_480p']);
    expect(outputs.map(({ VideoDescription }) => VideoDescription?.Height)).toEqual([720, 480]);
    expect(outputs.map(({ VideoDescription }) => VideoDescription?.Width)).toEqual([
      undefined,
      undefined,
    ]);
    expect(outputs.map(({ VideoDescription }) => VideoDescription?.CodecSettings)).toMatchObject([
      {
        Codec: 'H_264',
        H264Settings: {
          RateControlMode: 'QVBR',
          MaxBitrate: 2_500_000,
          FramerateControl: 'SPECIFIED',
          FramerateNumerator: 30,
          FramerateDenominator: 1,
        },
      },
      {
        Codec: 'H_264',
        H264Settings: {
          RateControlMode: 'QVBR',
          MaxBitrate: 1_000_000,
          FramerateControl: 'SPECIFIED',
          FramerateNumerator: 30,
          FramerateDenominator: 1,
        },
      },
    ]);
    expect(outputs.map(({ AudioDescriptions }) => AudioDescriptions?.[0]?.CodecSettings)).toEqual([
      {
        Codec: 'AAC',
        AacSettings: {
          Bitrate: 96_000,
          CodingMode: 'CODING_MODE_2_0',
          RateControlMode: 'CBR',
          SampleRate: 48_000,
        },
      },
      {
        Codec: 'AAC',
        AacSettings: {
          Bitrate: 96_000,
          CodingMode: 'CODING_MODE_2_0',
          RateControlMode: 'CBR',
          SampleRate: 48_000,
        },
      },
    ]);
  });
});
