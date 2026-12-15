/**
 * ACC-6 access regression matrix: runs every actor against every row in
 * test/support/access-matrix.ts and asserts only the access decision (status), never bodies.
 * route-policy-coverage.spec.ts fails when a route is in neither the matrix nor the allowlist.
 */
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import type { Env } from '../../src/config/env.schema.js';
import {
  ACCESS_MATRIX,
  MATRIX_ACTORS,
  type MatrixActor,
  type MatrixRow,
} from '../support/access-matrix.js';
import {
  createAccessMatrixFixture,
  type AccessMatrixFixture,
} from '../support/access-matrix-fixture.js';
import { createTestApp } from '../support/create-test-app.js';

type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

describe('Access regression matrix (e2e)', () => {
  let app: INestApplication;
  let origin: string;
  let fixture: AccessMatrixFixture;

  // The test database is reset per file, so the fixture needs no teardown.
  beforeAll(async () => {
    app = await createTestApp(AppModule);
    origin = app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', {
      infer: true,
    })[0]!;
    fixture = await createAccessMatrixFixture(app, origin);
  });

  afterAll(async () => {
    await app?.close();
  });

  it.each(ACCESS_MATRIX.map((row) => [row.note ? `${row.route} (${row.note})` : row.route, row]))(
    '%s',
    async (_name, row) => {
      const actual = {} as Record<MatrixActor, number>;
      // Denied actors go first so an allowed mutation cannot change what they would see.
      const actors = [...MATRIX_ACTORS].sort(
        (a, b) => Number(isSuccess(row.expect[a])) - Number(isSuccess(row.expect[b])),
      );
      for (const actor of actors) {
        const response = await send(row, actor);
        actual[actor] = response.status;
      }
      expect(actual).toEqual(row.expect);
    },
  );

  function send(row: MatrixRow, actor: MatrixActor) {
    const [method, path] = row.route.split(' ') as [string, string];
    const params = row.params?.(fixture.ids) ?? {};
    const url = path.replace(/:(\w+)/g, (_match, name: string) => {
      const value = params[name];
      if (!value) throw new Error(`${row.route}: no value for :${name}`);
      return value;
    });
    const call = request(app.getHttpServer())
      [method.toLowerCase() as HttpMethod](`/api/v1${url}`)
      .set('Origin', origin)
      .set('Cookie', fixture.cookies[actor]);
    return row.body ? call.send(row.body(fixture.ids)) : call;
  }
});

function isSuccess(status: number): boolean {
  return status < 300;
}
