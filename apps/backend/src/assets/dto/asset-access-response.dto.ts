import { ApiProperty } from '@nestjs/swagger';
import { AssetType } from '../../generated/prisma/client.js';

/** Short-lived URL for inline access to a READY asset file. */
export class AssetAccessResponseDto {
  @ApiProperty({ format: 'uri', description: 'For VIDEO, the CloudFront HLS playlist URL.' })
  url!: string;

  @ApiProperty({ type: String, format: 'date-time', description: 'URL or signed-cookie expiry.' })
  expiresAt!: Date;

  @ApiProperty({ enum: AssetType })
  type!: AssetType;

  @ApiProperty({ example: 'application/vnd.apple.mpegurl' })
  mimeType!: string;
}
