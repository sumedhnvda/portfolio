import { handleRequest } from '../server.mjs';

export default async function handler(request, response) {
  try {
    await handleRequest(request, response);
  } catch (error) {
    console.error(error);
    if (!response.headersSent) {
      response.writeHead(500, { 'content-type': 'text/html; charset=utf-8' });
      response.end('<h1>Something went wrong.</h1>');
    } else {
      response.end();
    }
  }
}
