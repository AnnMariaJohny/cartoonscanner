// AWS Lambda entry point (API Gateway HTTP API, payload v2).
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createApp } from './app';
import { DynamoStore, makeDocClient } from './dynamoStore';
import { tablesFromEnv } from './tables';

let app: ReturnType<typeof createApp> | undefined;

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> => {
  const started = Date.now();

  // CORS preflight. API Gateway normally answers it from the API's CORS settings; this is the fallback.
  if (event.requestContext.http.method === 'OPTIONS') {
    const allowed = process.env.ALLOWED_ORIGIN ?? '*';
    const origin = event.headers?.origin ?? '';
    const ok = allowed === '*' || origin === allowed || origin === 'http://localhost:5173';
    return {
      statusCode: 204,
      headers: {
        ...(ok ? { 'Access-Control-Allow-Origin': allowed === '*' ? '*' : origin } : {}),
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '3600',
      },
    };
  }
  app ??= createApp(new DynamoStore(makeDocClient(process.env.DYNAMO_ENDPOINT), tablesFromEnv()), { demoData: process.env.DEMO_DATA === 'true' });

  const claims = (event.requestContext as { authorizer?: { jwt?: { claims?: Record<string, string> } } }).authorizer?.jwt?.claims ?? {};
  const user = claims['cognito:username'] ?? claims.username ?? claims.sub ?? 'unknown';
  const body = event.body && event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;

  const res = await app({ method: event.requestContext.http.method, path: event.rawPath, body, user });

  // One JSON line per request. Never log bodies, passwords or tokens.
  console.log(JSON.stringify({
    level: 'info', requestId: event.requestContext.requestId, method: event.requestContext.http.method,
    path: event.rawPath, status: res.status, user, ms: Date.now() - started,
  }));
  return { statusCode: res.status, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(res.body) };
};
