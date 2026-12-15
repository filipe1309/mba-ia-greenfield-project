import {
  applyDecorators,
  Controller,
  Get,
  Head,
  Header,
  Headers,
  Param,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/auth.types';
import { ApiErrorEnvelope } from '../common/openapi/api-error-envelope.dto';
import { VideoReadService } from './video-read.service';

const errorSchema = { schema: { $ref: getSchemaPath(ApiErrorEnvelope) } };
function ReadContract(summary: string): MethodDecorator {
  return applyDecorators(
    Header('Cache-Control', 'no-store'),
    Throttle({
      default: {
        limit: 1200,
        ttl: 60000,
        getTracker: (req: Record<string, unknown>) =>
          (req.user as JwtPayload).sub,
      },
    }),
    ApiOperation({
      summary,
      description:
        'Owner-only ready artifact. Empty307 with method-specific SDK signature valid300s; bearer URL is not immediately revoked by logout. GET validates one Range; HEAD ignores Range. Bytes and206/416 come from storage, never the API.',
    }),
    ApiHeader({
      name: 'Range',
      required: false,
      description:
        'One bytes=start-end, bytes=start- or bytes=-suffix for GET; ignored on HEAD.',
    }),
    ApiResponse({
      status: 307,
      description: 'No media bytes or response body',
      headers: {
        Location: {
          description: 'Method-specific storage bearer URL (do not log)',
          schema: { type: 'string', format: 'uri' },
        },
        'Cache-Control': { schema: { type: 'string', enum: ['no-store'] } },
      },
    }),
    ApiResponse({
      status: 400,
      description: 'INVALID_RANGE on malformed/multiple GET Range',
      ...errorSchema,
    }),
    ApiResponse({ status: 401, description: 'JWT required', ...errorSchema }),
    ApiResponse({
      status: 404,
      description: 'Non-owner or missing resource (indistinguishable)',
      ...errorSchema,
    }),
    ApiResponse({
      status: 409,
      description: 'VIDEO_NOT_READY',
      ...errorSchema,
    }),
    ApiResponse({
      status: 429,
      description: 'Read operation rate limit exceeded',
      ...errorSchema,
    }),
    ApiResponse({
      status: 503,
      description: 'STORAGE_UNAVAILABLE',
      ...errorSchema,
    }),
  );
}

@ApiTags('videos')
@ApiBearerAuth('access-token')
@ApiExtraModels(ApiErrorEnvelope)
@Controller('videos')
export class VideoReadController {
  constructor(private readonly reads: VideoReadService) {}

  // Register each explicit HEAD before GET: Express otherwise may consume HEAD
  // through its implicit GET fallback and issue an unusable GET signature.
  @Head(':videoId/stream')
  @ReadContract('Resolve normalized video HEAD')
  async headStream(
    @CurrentUser() user: JwtPayload,
    @Param('videoId') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const result = await this.reads.resolve(user.sub, id, 'stream', 'HEAD');
    response.status(307).setHeader('Location', result.url).end();
  }

  @Get(':videoId/stream')
  @ReadContract('Resolve inline normalized video')
  async stream(
    @CurrentUser() user: JwtPayload,
    @Param('videoId') id: string,
    @Headers('range') range: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const result = await this.reads.resolve(
      user.sub,
      id,
      'stream',
      'GET',
      range,
    );
    response.status(307).setHeader('Location', result.url).end();
  }

  @Head(':videoId/download')
  @ReadContract('Resolve normalized attachment HEAD')
  async headDownload(
    @CurrentUser() user: JwtPayload,
    @Param('videoId') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const result = await this.reads.resolve(user.sub, id, 'download', 'HEAD');
    response.status(307).setHeader('Location', result.url).end();
  }

  @Get(':videoId/download')
  @ReadContract('Resolve normalized video attachment')
  async download(
    @CurrentUser() user: JwtPayload,
    @Param('videoId') id: string,
    @Headers('range') range: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const result = await this.reads.resolve(
      user.sub,
      id,
      'download',
      'GET',
      range,
    );
    response.status(307).setHeader('Location', result.url).end();
  }

  @Head(':videoId/thumbnail')
  @ReadContract('Resolve JPEG thumbnail HEAD')
  async headThumbnail(
    @CurrentUser() user: JwtPayload,
    @Param('videoId') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const result = await this.reads.resolve(user.sub, id, 'thumbnail', 'HEAD');
    response.status(307).setHeader('Location', result.url).end();
  }

  @Get(':videoId/thumbnail')
  @ReadContract('Resolve ready JPEG thumbnail')
  async thumbnail(
    @CurrentUser() user: JwtPayload,
    @Param('videoId') id: string,
    @Headers('range') range: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const result = await this.reads.resolve(
      user.sub,
      id,
      'thumbnail',
      'GET',
      range,
    );
    response.status(307).setHeader('Location', result.url).end();
  }
}
