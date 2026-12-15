/**
 * Static route checks: every route declares a policy, and every route that is not @Public or
 * @AuthenticatedOnly is in the access matrix or the no-record-scope allowlist (access-matrix.ts).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { ACCESS_MATRIX, NO_RECORD_SCOPE } from './access-matrix.js';

const SOURCE_DIRECTORY = resolve(dirname(fileURLToPath(import.meta.url)), '../../src');
const ROUTE_DECORATORS = new Set([
  'All',
  'Delete',
  'Get',
  'Head',
  'Options',
  'Patch',
  'Post',
  'Put',
  'Sse',
]);
const POLICY_DECORATORS = new Set(['AuthenticatedOnly', 'Public', 'RequirePermission']);
const NO_SCOPE_DECORATORS = new Set(['AuthenticatedOnly', 'Public']);

type Route = {
  /** `METHOD /path`, the key used by the access matrix and the allowlist. */
  key: string;
  location: string;
  hasPolicy: boolean;
  /** @Public or @AuthenticatedOnly: no record scope by definition. */
  exempt: boolean;
};

function getTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return getTypeScriptFiles(path);
    }
    return entry.isFile() && entry.name.endsWith('.ts') ? [path] : [];
  });
}

function getDecoratorName(decorator: ts.Decorator): string | undefined {
  const expression = decorator.expression;
  if (ts.isCallExpression(expression) && ts.isIdentifier(expression.expression)) {
    return expression.expression.text;
  }
  return ts.isIdentifier(expression) ? expression.text : undefined;
}

function getDecorators(node: ts.Node): readonly ts.Decorator[] {
  return ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
}

function hasAny(decorators: readonly ts.Decorator[], names: Set<string>): boolean {
  return decorators.some((decorator) => names.has(getDecoratorName(decorator) ?? ''));
}

/** Reads the path from `@Get('x')`, `@Controller('x')` or `@Controller({ path: 'x' })`. */
function getDecoratorPath(decorator: ts.Decorator, sourceFile: ts.SourceFile): string {
  const expression = decorator.expression;
  const argument = ts.isCallExpression(expression) ? expression.arguments[0] : undefined;
  if (!argument) {
    return '';
  }
  if (ts.isStringLiteral(argument)) {
    return argument.text;
  }
  if (ts.isObjectLiteralExpression(argument)) {
    const path = argument.properties.find(
      (property): property is ts.PropertyAssignment =>
        ts.isPropertyAssignment(property) && property.name.getText(sourceFile) === 'path',
    );
    if (!path) {
      return '';
    }
    return ts.isStringLiteral(path.initializer)
      ? path.initializer.text
      : `<${path.initializer.getText(sourceFile)}>`;
  }
  return `<${argument.getText(sourceFile)}>`;
}

function routeKey(method: string, ...segments: string[]): string {
  const path = segments.filter(Boolean).join('/');
  return `${method.toUpperCase()} /${path}`;
}

function collectRoutes(): Route[] {
  const routes: Route[] = [];
  for (const filePath of getTypeScriptFiles(SOURCE_DIRECTORY)) {
    const sourceFile = ts.createSourceFile(
      filePath,
      readFileSync(filePath, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );

    for (const statement of sourceFile.statements) {
      if (!ts.isClassDeclaration(statement)) {
        continue;
      }
      const classDecorators = getDecorators(statement);
      const controller = classDecorators.find(
        (decorator) => getDecoratorName(decorator) === 'Controller',
      );
      if (!controller) {
        continue;
      }
      const controllerPath = getDecoratorPath(controller, sourceFile);
      const className = statement.name?.text ?? '<anonymous>';

      for (const member of statement.members) {
        if (!ts.isMethodDeclaration(member)) {
          continue;
        }
        const methodDecorators = getDecorators(member);
        const route = methodDecorators.find((decorator) =>
          ROUTE_DECORATORS.has(getDecoratorName(decorator) ?? ''),
        );
        if (!route) {
          continue;
        }
        const methodName = member.name?.getText(sourceFile) ?? '<computed>';
        routes.push({
          key: routeKey(
            getDecoratorName(route)!,
            controllerPath,
            getDecoratorPath(route, sourceFile),
          ),
          location: `${relative(SOURCE_DIRECTORY, filePath)}: ${className}.${methodName}`,
          hasPolicy:
            hasAny(classDecorators, POLICY_DECORATORS) ||
            hasAny(methodDecorators, POLICY_DECORATORS),
          exempt:
            hasAny(classDecorators, NO_SCOPE_DECORATORS) ||
            hasAny(methodDecorators, NO_SCOPE_DECORATORS),
        });
      }
    }
  }
  return routes;
}

describe('route authorization policy coverage', () => {
  const routes = collectRoutes();
  const matrixKeys = new Set(ACCESS_MATRIX.map((row) => row.route));
  const allowlistKeys = NO_RECORD_SCOPE.flatMap((group) => group.routes);

  it('requires every controller route to declare an explicit policy', () => {
    const missing = routes.filter((route) => !route.hasPolicy).map((route) => route.location);

    expect(routes.length).toBeGreaterThan(0);
    expect(
      missing,
      `Routes missing @RequirePermission, @Public, or @AuthenticatedOnly:\n${missing.join('\n')}`,
    ).toEqual([]);
  });

  it('requires every scoped route to have an access-matrix row or a no-record-scope reason', () => {
    const covered = new Set([...matrixKeys, ...allowlistKeys]);
    const missing = routes
      .filter((route) => !route.exempt && !covered.has(route.key))
      .map((route) => `  '${route.key}'  (${route.location})`);

    expect(
      missing,
      'Routes missing from the access matrix. Add a row to ACCESS_MATRIX in ' +
        'test/support/access-matrix.ts with the expected status per actor, or, for a global ' +
        'resource with no record scope, add it to NO_RECORD_SCOPE with a reason ' +
        `(see docs/access.md):\n${missing.join('\n')}`,
    ).toEqual([]);
  });

  it('names only existing, non-exempt routes in the matrix and the allowlist', () => {
    const scoped = new Set(routes.filter((route) => !route.exempt).map((route) => route.key));
    const stale = [...matrixKeys, ...allowlistKeys].filter((key) => !scoped.has(key));

    expect(
      stale,
      `Access matrix or NO_RECORD_SCOPE names a route that does not exist or is @Public/@AuthenticatedOnly; ` +
        `fix or remove it:\n${stale.join('\n')}`,
    ).toEqual([]);
  });

  it('never lists a route in both the matrix and the allowlist, or twice in the allowlist', () => {
    const duplicates = allowlistKeys.filter(
      (key, index) => matrixKeys.has(key) || allowlistKeys.indexOf(key) !== index,
    );

    expect(duplicates, `Classify each route once:\n${duplicates.join('\n')}`).toEqual([]);
  });

  it('gives every no-record-scope group a reason', () => {
    expect(NO_RECORD_SCOPE.filter((group) => group.reason.trim() === '')).toEqual([]);
  });
});
