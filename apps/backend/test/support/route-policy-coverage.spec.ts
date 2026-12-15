import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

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
// assignment.template.read is granted before route wiring (ACC-5); this test checks route policy
// declarations, not whether every seeded grant already has a route.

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

describe('route authorization policy coverage', () => {
  it('requires every controller route to declare an explicit policy', () => {
    const routes: string[] = [];
    let routeCount = 0;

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
        if (!classDecorators.some((decorator) => getDecoratorName(decorator) === 'Controller')) {
          continue;
        }

        const className = statement.name?.text ?? '<anonymous>';
        const classHasPolicy = classDecorators.some((decorator) =>
          POLICY_DECORATORS.has(getDecoratorName(decorator) ?? ''),
        );

        for (const member of statement.members) {
          if (!ts.isMethodDeclaration(member)) {
            continue;
          }

          const methodDecorators = getDecorators(member);
          if (
            !methodDecorators.some((decorator) =>
              ROUTE_DECORATORS.has(getDecoratorName(decorator) ?? ''),
            )
          ) {
            continue;
          }

          routeCount += 1;
          const methodName = member.name?.getText(sourceFile) ?? '<computed>';
          const hasPolicy =
            classHasPolicy ||
            methodDecorators.some((decorator) =>
              POLICY_DECORATORS.has(getDecoratorName(decorator) ?? ''),
            );
          if (!hasPolicy) {
            routes.push(`${relative(SOURCE_DIRECTORY, filePath)}: ${className}.${methodName}`);
          }
        }
      }
    }

    expect(routeCount).toBeGreaterThan(0);
    expect(
      routes,
      `Routes missing @RequirePermission, @Public, or @AuthenticatedOnly:\n${routes.join('\n')}`,
    ).toEqual([]);
  });
});
