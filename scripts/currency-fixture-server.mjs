import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 4010);
const rates = Object.freeze({ USD: '1', XTS: '2', EUR: '0.9', GBP: '0.8' });

const server = createServer((request, response) => {
  if (request.url === '/health') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  if (request.url?.startsWith('/latest')) {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ base: 'USD', rates }));
    return;
  }

  response.writeHead(404, { 'content-type': 'application/json' });
  response.end(JSON.stringify({ error: 'not_found' }));
});

server.listen(port, '0.0.0.0');

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
