import {
  CreateBucketCommand,
  GetBucketPolicyCommand,
  HeadBucketCommand,
  S3Client,
} from '@aws-sdk/client-s3';

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing configuration: ${name}`);
  return value;
}

async function main() {
  const endpoint = required('STORAGE_INTERNAL_ENDPOINT');
  const bucket = required('STORAGE_BUCKET');
  const client = new S3Client({
    endpoint,
    region: required('STORAGE_REGION'),
    forcePathStyle: true,
    credentials: {
      accessKeyId: required('STORAGE_ACCESS_KEY'),
      secretAccessKey: required('STORAGE_SECRET_KEY'),
    },
  });
  try {
    try {
      await client.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch (error) {
      if (error?.$metadata?.httpStatusCode !== 404) throw error;
      await client.send(new CreateBucketCommand({ Bucket: bucket }));
    }
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
    let noPolicy = false;
    try {
      await client.send(new GetBucketPolicyCommand({ Bucket: bucket }));
    } catch (error) {
      if (error?.name !== 'NoSuchBucketPolicy') throw error;
      noPolicy = true;
    }
    if (!noPolicy) throw new Error('Refusing bucket with an existing access policy');
    const anonymous = await fetch(
      `${endpoint}/${encodeURIComponent(bucket)}`,
      { signal: AbortSignal.timeout(10_000) },
    );
    await anonymous.body?.cancel();
    if (anonymous.status !== 403) {
      throw new Error('Anonymous bucket access must return 403');
    }
    console.log(JSON.stringify({ bucket, head: 'OK', anonymous: 403, policy: 'absent' }));
  } finally {
    client.destroy();
  }
}

try {
  await main();
} catch (error) {
  // Do not print SDK objects/requests, credentials, or signed URLs.
  console.error(error instanceof Error ? error.name : 'Bootstrap failed');
  process.exitCode = 1;
}
