import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app.js';
import {
  DEFAULT_CORS_ALLOWED_ORIGINS,
  parseCorsAllowedOrigins,
} from '../../../src/common/web/corsMiddleware.js';

describe('CORS 미들웨어 (AC105–AC107)', () => {
  it('CORS_ALLOWED_ORIGINS 파싱은 미설정·공백일 때 기본 목록을 반환하고 쉼표·공백·후행 슬래시를 정규화한다', () => {
    expect(parseCorsAllowedOrigins(undefined)).toEqual(DEFAULT_CORS_ALLOWED_ORIGINS);
    expect(parseCorsAllowedOrigins('   ')).toEqual(DEFAULT_CORS_ALLOWED_ORIGINS);
    expect(parseCorsAllowedOrigins(', ,')).toEqual(DEFAULT_CORS_ALLOWED_ORIGINS);
    expect(
      parseCorsAllowedOrigins(' http://localhost:8081/ , https://blog.example.com/// '),
    ).toEqual(['http://localhost:8081', 'https://blog.example.com']);
  });

  it('허용된 출처의 일반 요청에 Access-Control-Allow-Origin과 Vary 헤더를 반환하고 세션 쿠키·credentials를 노출하지 않는다 (AC105, AC107)', async () => {
    const app = createApp();

    const response = await request(app).get('/health').set('Origin', 'http://localhost:8081');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    expect(response.headers['vary']).toBe('Origin');
    expect(response.headers['access-control-allow-credentials']).toBeUndefined();
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('허용된 출처의 OPTIONS preflight 요청에 204 No Content와 허용 메서드·헤더를 반환한다 (AC106)', async () => {
    const app = createApp();

    const response = await request(app)
      .options('/api/v1/posts')
      .set('Origin', 'http://localhost:8081')
      .set('Access-Control-Request-Method', 'PUT')
      .set('Access-Control-Request-Headers', 'Authorization, Content-Type');

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    expect(response.headers['access-control-allow-methods']).toBe(
      'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    );
    expect(response.headers['access-control-allow-headers']).toBe(
      'Authorization, Content-Type, Accept',
    );
    expect(response.headers['access-control-allow-credentials']).toBeUndefined();
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('커스텀 corsAllowedOrigins 주입 시 허용 출처만 허용하고 미허용 출처에는 Access-Control-Allow-Origin을 반환하지 않는다 (AC107)', async () => {
    const app = createApp({ corsAllowedOrigins: ['https://app.example.com/'] });

    const allowedRes = await request(app).get('/health').set('Origin', 'https://app.example.com');
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers['access-control-allow-origin']).toBe('https://app.example.com');

    const deniedRes = await request(app).get('/health').set('Origin', 'http://localhost:8081');
    expect(deniedRes.status).toBe(200);
    expect(deniedRes.headers['access-control-allow-origin']).toBeUndefined();
    expect(deniedRes.headers['access-control-allow-credentials']).toBeUndefined();

    const noOriginRes = await request(app).get('/health');
    expect(noOriginRes.status).toBe(200);
    expect(noOriginRes.headers['access-control-allow-origin']).toBeUndefined();
  });
});
