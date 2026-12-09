import { ApiProperty } from '@nestjs/swagger';
import { AssetType } from '../../generated/prisma/client.js';

export class LearningAssetAccessViewerDto {
  @ApiProperty()
  name!: string;

  @ApiProperty()
  steamxId!: string;

  @ApiProperty()
  schoolName!: string;

  @ApiProperty({ format: 'date-time' })
  issuedAt!: string;
}

export class LearningAssetAccessResponseDto {
  @ApiProperty({ format: 'uri', description: 'For VIDEO, the CloudFront HLS playlist URL.' })
  url!: string;

  @ApiProperty({ format: 'date-time', description: 'URL or signed-cookie expiry.' })
  expiresAt!: string;

  @ApiProperty({ enum: AssetType })
  type!: AssetType;

  @ApiProperty()
  mimeType!: string;

  @ApiProperty({ type: () => LearningAssetAccessViewerDto })
  viewer!: LearningAssetAccessViewerDto;
}
