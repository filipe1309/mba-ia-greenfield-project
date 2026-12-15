import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtraModels,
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
import { CreateUploadSessionDto } from './dto/create-upload-session.dto';
import { SignUploadPartsDto } from './dto/sign-upload-parts.dto';
import { CompleteUploadSessionDto } from './dto/complete-upload-session.dto';
import { UploadCompletionResponseDto } from './dto/upload-completion-response.dto';
import { UploadCompletionService } from './upload-completion.service';
import type { UploadCompletionResult } from './upload-completion-store.service';
import {
  SignedPartsDto,
  StoredPartsDto,
  UploadSessionCreatedDto,
  VideoStatusDto,
} from './dto/upload-control-response.dto';
import { UploadCreationService } from './upload-creation.service';
import { UploadPartsService } from './upload-parts.service';
import { UploadAbortService } from './upload-abort.service';
import { VideosService } from './videos.service';
import type { UploadCreationResult, VideoStatusResult } from './videos.types';
import type {
  ListedPartsResult,
  SignedPartsResult,
} from './upload-parts.service';

const tracker = (req: Record<string, unknown>): string =>
  (req.user as JwtPayload).sub;
const errors = { schema: { $ref: getSchemaPath(ApiErrorEnvelope) } };

@ApiTags('videos')
@ApiBearerAuth('access-token')
@ApiExtraModels(ApiErrorEnvelope)
@ApiResponse({ status: 401, description: 'JWT required', ...errors })
@ApiResponse({
  status: 429,
  description: 'Operation rate limit exceeded',
  ...errors,
})
@Controller('videos')
export class VideosController {
  constructor(
    private readonly creation: UploadCreationService,
    private readonly parts: UploadPartsService,
    private readonly aborts: UploadAbortService,
    private readonly videos: VideosService,
    private readonly completion: UploadCompletionService,
  ) {}

  @Post('upload-sessions')
  @Throttle({ default: { limit: 10, ttl: 60000, getTracker: tracker } })
  @ApiOperation({
    summary: 'Create a durable video draft',
    description:
      'Requires explicit title; returns durable IDs even when storage initiation is deferred. No media bytes accepted.',
  })
  @ApiResponse({
    status: 201,
    type: UploadSessionCreatedDto,
    headers: {
      Location: {
        description: 'Private status resource',
        schema: { type: 'string' },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Invalid input', ...errors })
  @ApiResponse({
    status: 409,
    description: 'Channel or state conflict',
    ...errors,
  })
  @ApiResponse({
    status: 503,
    description: 'Infrastructure unavailable before durable creation',
    ...errors,
  })
  async create(
    @CurrentUser() user: JwtPayload,
    @Body() body: CreateUploadSessionDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UploadCreationResult> {
    const result = await this.creation.create(user.sub, body);
    response.setHeader('Location', result.location);
    return result;
  }

  @Post(':videoId/upload-sessions/:sessionId/part-urls')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 120, ttl: 60000, getTracker: tracker } })
  @ApiOperation({
    summary: 'Sign or renew upload parts',
    description:
      'Resumes initiating drafts when safe; signs up to12 MD5-bound parts for900s without extending the absolute24h session.',
  })
  @ApiResponse({ status: 200, type: SignedPartsDto })
  @ApiResponse({
    status: 400,
    description: 'Invalid batch or geometry',
    ...errors,
  })
  @ApiResponse({ status: 404, description: 'Resource not found', ...errors })
  @ApiResponse({
    status: 409,
    description: 'State, generation or expiry conflict',
    ...errors,
  })
  @ApiResponse({
    status: 503,
    description: 'Storage or capacity unavailable',
    ...errors,
  })
  async sign(
    @CurrentUser() user: JwtPayload,
    @Param('videoId') videoId: string,
    @Param('sessionId') sessionId: string,
    @Body() body: SignUploadPartsDto,
  ): Promise<SignedPartsResult> {
    return await this.parts.sign(user.sub, videoId, sessionId, body.parts);
  }

  @Get(':videoId/upload-sessions/:sessionId/parts')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 1200, ttl: 60000, getTracker: tracker } })
  @ApiOperation({
    summary: 'List uploaded parts',
    description:
      'Traverses storage pagination and returns only partNumber, ETag and decimal size for the owner.',
  })
  @ApiResponse({ status: 200, type: StoredPartsDto })
  @ApiResponse({ status: 404, description: 'Resource not found', ...errors })
  @ApiResponse({
    status: 409,
    description: 'State or expiry conflict',
    ...errors,
  })
  @ApiResponse({ status: 503, description: 'Storage unavailable', ...errors })
  async list(
    @CurrentUser() user: JwtPayload,
    @Param('videoId') videoId: string,
    @Param('sessionId') sessionId: string,
  ): Promise<ListedPartsResult> {
    return await this.parts.list(user.sub, videoId, sessionId);
  }

  @Post(':videoId/upload-sessions/:sessionId/completion')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 120, ttl: 60000, getTracker: tracker } })
  @ApiOperation({
    summary: 'Complete an upload with durable processing intent',
    description:
      'Validates real parts and original identity. Commits completed/processing/outbox atomically without waiting for Redis or media processing; identical replay returns current state.',
  })
  @ApiResponse({ status: 202, type: UploadCompletionResponseDto })
  @ApiResponse({
    status: 400,
    description: 'Invalid manifest input',
    ...errors,
  })
  @ApiResponse({ status: 404, description: 'Resource not found', ...errors })
  @ApiResponse({
    status: 409,
    description: 'Manifest, state or expiry conflict',
    ...errors,
  })
  @ApiResponse({
    status: 503,
    description: 'Storage result or ownership of remote operation uncertain',
    ...errors,
  })
  async complete(
    @CurrentUser() user: JwtPayload,
    @Param('videoId') videoId: string,
    @Param('sessionId') sessionId: string,
    @Body() body: CompleteUploadSessionDto,
  ): Promise<UploadCompletionResult> {
    return await this.completion.complete(
      user.sub,
      videoId,
      sessionId,
      body.parts,
    );
  }

  @Delete(':videoId/upload-sessions/:sessionId')
  @HttpCode(204)
  @Throttle({ default: { limit: 120, ttl: 60000, getTracker: tracker } })
  @ApiOperation({
    summary: 'Abort an upload',
    description:
      'Persists abort intent. Returns503 while external writers remain uncertain; never releases capacity by time alone.',
  })
  @ApiResponse({ status: 204, description: 'Abort confirmed; video retained' })
  @ApiResponse({ status: 404, description: 'Resource not found', ...errors })
  @ApiResponse({
    status: 409,
    description: 'Completion or generation conflict',
    ...errors,
  })
  @ApiResponse({
    status: 503,
    description: 'Storage cleanup or writer quiescence uncertain',
    ...errors,
  })
  async abort(
    @CurrentUser() user: JwtPayload,
    @Param('videoId') videoId: string,
    @Param('sessionId') sessionId: string,
  ): Promise<void> {
    await this.aborts.abort(user.sub, videoId, sessionId);
  }

  @Get(':videoId')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 1200, ttl: 60000, getTracker: tracker } })
  @ApiOperation({
    summary: 'Get private video status',
    description:
      'Owner-only projection; no bucket, object key, upload ID, credentials or signed URLs.',
  })
  @ApiResponse({ status: 200, type: VideoStatusDto })
  @ApiResponse({ status: 404, description: 'Resource not found', ...errors })
  async status(
    @CurrentUser() user: JwtPayload,
    @Param('videoId') videoId: string,
  ): Promise<VideoStatusResult> {
    return await this.videos.status(user.sub, videoId);
  }
}
