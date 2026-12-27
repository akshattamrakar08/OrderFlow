// Local HTTPS front door: https://orderflow -> the API on https://localhost:3000.
// It terminates TLS with the dev certificate and forwards every request unchanged. The API's own
// certificate is checked against that same dev certificate, so nothing is skipped.
import { readFileSync } from 'node:fs';
import https from 'node:https';

const listenPort = Number(process.env.PROXY_PORT ?? 443);
const targetHost = process.env.PROXY_TARGET_HOST ?? '127.0.0.1';
const targetPort = Number(process.env.PROXY_TARGET_PORT ?? 3000);
const targetName = process.env.PROXY_TARGET_NAME ?? 'localhost';
const key = readFileSync(process.env.TLS_KEY_PATH ?? '/certs/localhost-key.pem');
const cert = readFileSync(process.env.TLS_CERT_PATH ?? '/certs/localhost-cert.pem');

https
  .createServer({ key, cert }, (request, response) => {
    const upstream = https.request(
      {
        host: targetHost,
        port: targetPort,
        servername: targetName,
        ca: cert,
        method: request.method,
        path: request.url,
        headers: {
          ...request.headers,
          'x-forwarded-for': request.socket.remoteAddress,
          'x-forwarded-proto': 'https',
          'x-forwarded-host': request.headers.host,
        },
      },
      (upstreamResponse) => {
        response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
        upstreamResponse.pipe(response);
      },
    );
    upstream.on('error', (error) => {
      response.writeHead(502, { 'content-type': 'text/plain' });
      response.end(
        `The API is not reachable at ${targetHost}:${targetPort} (${error.code ?? error.message}).\n`,
      );
    });
    request.pipe(upstream);
  })
  .listen(listenPort, () =>
    console.log(`HTTPS proxy on :${listenPort} -> https://${targetHost}:${targetPort}`),
  );
