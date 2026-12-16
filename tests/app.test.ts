import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('createApp', () => {
  it('GET /health 요청에 200 OK와 status ok를 반환하고 x-powered-by 및 세션 쿠키를 노출하지 않는다', async () => {
    const app = createApp();

    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('잘못된 JSON 본문 요청 시 400 Bad Request 표준 오류 응답을 반환한다', async () => {
    const app = createApp();

    const response = await request(app)
      .post('/health')
      .set('Content-Type', 'application/json')
      .send('{ invalid json');

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST_BODY');
    expect(response.body.message).toBe('요청 본문을 읽을 수 없습니다.');
    expect(typeof response.body.timestamp).toBe('string');
  });
});
