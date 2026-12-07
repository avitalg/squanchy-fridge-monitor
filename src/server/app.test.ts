import request from 'supertest';
import { createTestApi } from './test/api.ts';

const app = () => createTestApi().app;

describe('HTTP conventions for every /api route', () => {
  it('describes errors as RFC 9457 problem details', async () => {
    const response = await request(app()).post('/api/fridges').send({ branch: '' });
    expect(response.status).toBe(400);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      detail: 'Branch is required',
    });
  });

  it('answers an unknown path with a 404 problem', async () => {
    const response = await request(app()).get('/api/nope');
    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(response.body.title).toBe('Not Found');
  });

  it('answers a method a path does not support with 405 and the methods it does', async () => {
    const overview = await request(app()).delete('/api/overview');
    expect(overview.status).toBe(405);
    expect(overview.headers.allow).toBe('GET, HEAD');

    const fridge = await request(app()).patch('/api/fridges/1').send({});
    expect(fridge.status).toBe(405);
    expect(fridge.headers.allow).toBe('GET, HEAD, PUT, DELETE');
  });

  it('answers OPTIONS with the methods a path supports', async () => {
    const response = await request(app()).options('/api/fridges');
    expect(response.status).toBe(204);
    expect(response.headers.allow).toBe('GET, HEAD, POST');
  });

  it('refuses a body that is not JSON with 415', async () => {
    const response = await request(app())
      .post('/api/fridges')
      .set('Content-Type', 'text/plain')
      .send('branch=Haifa');
    expect(response.status).toBe(415);
    expect(response.body.detail).toBe('Send the body as JSON (Content-Type: application/json)');
  });

  it('says so when the JSON is broken', async () => {
    const response = await request(app())
      .post('/api/fridges')
      .set('Content-Type', 'application/json')
      .send('{"branch":');
    expect(response.status).toBe(400);
    expect(response.body.detail).toBe('The body is not valid JSON');
  });

  it('does not say which framework runs the server', async () => {
    const response = await request(app()).get('/api/overview');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
