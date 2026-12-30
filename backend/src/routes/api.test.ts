import { describe, expect, it } from 'vitest';
import { createApiApp } from './api.js';

describe('API CORS, health, and OpenAPI docs', () => {
  it('returns Access-Control-Allow-Origin for localhost:5173 preflight requests', async () => {
    const app = createApiApp();

    const preflightAuth = await app.request('/api/v1/auth/me', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'Content-Type',
      },
    });

    expect(preflightAuth.status).toBe(204);
    expect(preflightAuth.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    expect(preflightAuth.headers.get('access-control-allow-credentials')).toBe('true');

    const preflightDashboard = await app.request('/api/v1/rooms/current/dashboard', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'GET',
      },
    });

    expect(preflightDashboard.status).toBe(204);
    expect(preflightDashboard.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:5173',
    );
  });

  it('includes CORS headers on /health responses', async () => {
    const app = createApiApp();
    const res = await app.request('/health', {
      headers: { Origin: 'http://localhost:5173' },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
  });

  it('serves OpenAPI 3.1 spec at /openapi.json and Scalar UI at /docs', async () => {
    const app = createApiApp();

    const specRes = await app.request('/openapi.json');
    expect(specRes.status).toBe(200);
    const spec = (await specRes.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.paths['/api/v1/auth/login']).toBeDefined();
    expect(spec.paths['/api/v1/auth/change-password']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/expenses']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/duties']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/duties/templates']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/duties/auto-assign']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/duties/assignments/{id}/reassign']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/duties/assignments/{id}']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/duties/exemptions']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/duties/swaps']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/duties/assignments/{id}/swap-requests']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/duties/swap-requests']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/duties/swap-requests/{id}/respond']).toBeDefined();
    expect(spec.paths['/api/v1/rooms/current/duties/assignments/{id}/swap']).toBeUndefined();
    expect(spec.paths['/api/v1/super-admin/tables']).toBeDefined();
    expect(spec.paths['/api/v1/super-admin/tables/{table}/reset']).toBeDefined();
    expect(spec.paths['/api/v1/super-admin/duties/assignments/{id}/reassign']).toBeDefined();

    const docsRes = await app.request('/docs');
    expect(docsRes.status).toBe(200);
    const html = await docsRes.text();
    expect(html.toLowerCase()).toContain('scalar');
  });

  it('does not accept a room-member cookie as Super Admin authentication', async () => {
    const app = createApiApp();
    const response = await app.request('/api/v1/super-admin/tables', {
      headers: { Cookie: 'cohab_session=room-session-token' },
    });

    expect(response.status).toBe(401);
  });
});
