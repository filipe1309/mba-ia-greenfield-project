import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { createTestDataSource } from '../test/create-test-data-source';
import { cleanAllTables } from '../test/create-test-data-source';
import { seedVideo, seedSession } from '../test/video-persistence';
import { ProcessingOutbox } from './entities/processing-outbox.entity';
import { ResourceReservation } from './entities/resource-reservation.entity';

describe('Processing persistence (integration)', () => {
  let module: TestingModule;
  let db: DataSource;
  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        {
          provide: DataSource,
          useFactory: async () =>
            await createTestDataSource([], { synchronize: false }).initialize(),
        },
      ],
    }).compile();
    db = module.get(DataSource);
  });
  afterAll(async () => {
    if (db?.isInitialized) await db.destroy();
    await module?.close();
  });
  beforeEach(async () => {
    await cleanAllTables(db);
  });
  async function outbox(videoId: string) {
    return await db.query<Record<string, unknown>[]>(
      'INSERT INTO video_processing_outbox(video_id,payload) VALUES($1,$2) RETURNING *',
      [
        videoId,
        {
          version: 1,
          videoId,
          generation: 1,
          originalKey: `original/${videoId}`,
        },
      ],
    );
  }
  it('defaults durable execution/publication budgets and scheduling independently', async () => {
    const { videoId } = await seedVideo(db);
    const [intent] = await outbox(videoId);
    expect(intent).toMatchObject({
      generation: 1,
      event_type: 'processing-requested',
      payload_version: 1,
      execution_attempts: 0,
      publish_attempts: 0,
      dispatched_at: null,
      terminal_at: null,
      lease_until: null,
    });
    expect(intent.available_at).toBeInstanceOf(Date);
    expect(intent.next_attempt_at).toBeInstanceOf(Date);
    await db.query(
      'UPDATE video_processing_outbox SET execution_attempts=5, publish_attempts=100, dispatched_at=now() WHERE id=$1',
      [intent.id],
    );
    const [stored] = await db.query<Record<string, unknown>[]>(
      'SELECT * FROM video_processing_outbox WHERE id=$1',
      [intent.id],
    );
    expect(stored).toMatchObject({
      execution_attempts: 5,
      publish_attempts: 100,
      terminal_at: null,
    });
  });
  it('rejects duplicate intent and invalid budgets/versions/generation', async () => {
    const { videoId } = await seedVideo(db);
    const [intent] = await outbox(videoId);
    await expect(outbox(videoId)).rejects.toMatchObject({ code: '23505' });
    for (const change of [
      'execution_attempts=-1',
      'execution_attempts=6',
      'publish_attempts=-1',
      'generation=0',
      'payload_version=2',
      "event_type='other'",
    ]) {
      await expect(
        db.query(`UPDATE video_processing_outbox SET ${change} WHERE id=$1`, [
          intent.id,
        ]),
      ).rejects.toMatchObject({ code: '23514' });
    }
  });
  it('keeps payload and reservation location/lease information private in repository reads', async () => {
    const { videoId } = await seedVideo(db);
    const [intent] = await outbox(videoId);
    const [reservation] = await db.query<{ id: string }[]>(
      "INSERT INTO video_resource_reservations(video_id,device_group) VALUES($1,'host-media') RETURNING id",
      [videoId],
    );
    const storedIntent = await db
      .getRepository(ProcessingOutbox)
      .findOneByOrFail({ id: intent.id as string });
    for (const field of ['payload', 'lease_token', 'lease_until'])
      expect(
        JSON.parse(JSON.stringify(storedIntent)) as unknown,
      ).not.toHaveProperty(field);
    const storedReservation = await db
      .getRepository(ResourceReservation)
      .findOneByOrFail({ id: reservation.id });
    for (const field of [
      'device_group',
      'fence',
      'lease_until',
      'last_signed_put_expires_at',
    ])
      expect(
        JSON.parse(JSON.stringify(storedReservation)) as unknown,
      ).not.toHaveProperty(field);
  });
  it('keeps bigint ledger exact and stale reservations unresolved until explicit quiescence', async () => {
    const { videoId } = await seedVideo(db);
    const sessionId = await seedSession(db, videoId);
    const [reservation] = await db.query<Record<string, unknown>[]>(
      'INSERT INTO video_resource_reservations(video_id,upload_session_id,device_group,projected_bytes) VALUES($1,$2,$3,$4) RETURNING *',
      [videoId, sessionId, 'host-media', '9007199254740993'],
    );
    expect(reservation).toMatchObject({
      generation: 1,
      writer_state: 'reserved',
      fence: '0',
      projected_bytes: '9007199254740993',
      materialized_bytes: '0',
      lease_until: null,
      last_signed_put_expires_at: null,
    });
    await db.query(
      "UPDATE video_resource_reservations SET writer_state='unresolved',lease_until=now()-interval '1 minute' WHERE id=$1",
      [reservation.id],
    );
    const [stored] = await db.query<Record<string, unknown>[]>(
      'SELECT * FROM video_resource_reservations WHERE id=$1',
      [reservation.id],
    );
    expect(stored.writer_state).toBe('unresolved');
    await expect(
      db.query('DELETE FROM video_upload_sessions WHERE id=$1', [sessionId]),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      db.query('DELETE FROM videos WHERE id=$1', [videoId]),
    ).rejects.toMatchObject({ code: '23503' });
    for (const change of [
      'projected_bytes=-1',
      'materialized_bytes=-1',
      'fence=-1',
      'generation=0',
      "writer_state='expired'",
    ]) {
      await expect(
        db.query(
          `UPDATE video_resource_reservations SET ${change} WHERE id=$1`,
          [reservation.id],
        ),
      ).rejects.toMatchObject({ code: '23514' });
    }
  });
  it.each(['video', 'generation'] as const)(
    'rejects cross-%s upload bindings',
    async (mismatch) => {
      const { videoId } = await seedVideo(db);
      const other = await seedVideo(db);
      const sessionId = await seedSession(db, videoId);
      await expect(
        db.query(
          'INSERT INTO video_resource_reservations(video_id,generation,upload_session_id,device_group) VALUES($1,$2,$3,$4)',
          [
            mismatch === 'video' ? other.videoId : videoId,
            mismatch === 'generation' ? 2 : 1,
            sessionId,
            'host-media',
          ],
        ),
      ).rejects.toMatchObject({ code: '23503' });
    },
  );

  it('preserves matched historical generations and null processing bindings with RESTRICT', async () => {
    const { videoId } = await seedVideo(db);
    const sessionId = await seedSession(db, videoId);
    await db.query('UPDATE videos SET generation=2 WHERE id=$1', [videoId]);
    await expect(
      db.query(
        "INSERT INTO video_resource_reservations(video_id,generation,upload_session_id,device_group) VALUES($1,1,$2,'host-media'),($1,2,NULL,'host-media')",
        [videoId, sessionId],
      ),
    ).resolves.toBeDefined();
    await expect(
      db.query('UPDATE video_upload_sessions SET generation=2 WHERE id=$1', [
        sessionId,
      ]),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      db.query('DELETE FROM video_upload_sessions WHERE id=$1', [sessionId]),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      db.query('DELETE FROM videos WHERE id=$1', [videoId]),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('provides migrated durable outbox and reservation tables', async () => {
    const tables = await db.query<{ table_name: string }[]>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('video_processing_outbox','video_resource_reservations') ORDER BY table_name`,
    );
    expect(tables.map((table) => table.table_name)).toEqual([
      'video_processing_outbox',
      'video_resource_reservations',
    ]);
  });
});
