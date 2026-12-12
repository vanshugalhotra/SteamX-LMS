import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { EdgeProtectionStack } from '../lib/edge-protection-stack.js';
import { stagingConfig } from '../lib/environments/staging.js';

function createTemplate(allLimit = stagingConfig.edge.rateLimitsPer5Min.all) {
  const app = new App();
  const config = {
    ...stagingConfig,
    account: '123456789012',
    edge: {
      ...stagingConfig.edge,
      rateLimitsPer5Min: { ...stagingConfig.edge.rateLimitsPer5Min, all: allLimit },
    },
  };
  const stack = new EdgeProtectionStack(app, 'SteamxStagingEdgeProtection', config, {
    stackName: 'SteamxStagingEdgeProtection',
    env: { account: config.account, region: 'us-east-1' },
    crossRegionReferences: true,
  });
  return Template.fromStack(stack);
}

describe('EdgeProtectionStack', () => {
  it('creates an allow-by-default CloudFront ACL with ordered rate and reputation rules', () => {
    const template = createTemplate();
    const acls = Object.values(template.findResources('AWS::WAFv2::WebACL'));
    expect(acls).toHaveLength(1);
    const properties = acls[0]?.Properties;
    expect(properties).toMatchObject({
      Scope: 'CLOUDFRONT',
      DefaultAction: { Allow: {} },
    });

    const rules = properties?.Rules as Array<Record<string, unknown>>;
    expect(rules.map((rule) => rule.Name)).toEqual([
      'AmazonIpReputationList',
      'LoginPer5Min',
      'ApiPer5Min',
      'AllRequestsPer5Min',
    ]);
    expect(rules.map((rule) => rule.Priority)).toEqual([0, 1, 2, 3]);
    expect(rules[0]).toMatchObject({ OverrideAction: { None: {} } });
    expect(rules[0]).not.toHaveProperty('Action');
    expect(
      rules
        .slice(1)
        .every(
          (rule) =>
            typeof rule.Action === 'object' && rule.Action !== null && 'Block' in rule.Action,
        ),
    ).toBe(true);
    expect(
      rules.every((rule) => {
        const visibility = rule.VisibilityConfig;
        return (
          typeof visibility === 'object' &&
          visibility !== null &&
          'CloudWatchMetricsEnabled' in visibility &&
          visibility.CloudWatchMetricsEnabled === true &&
          'SampledRequestsEnabled' in visibility &&
          visibility.SampledRequestsEnabled === true &&
          'MetricName' in visibility &&
          typeof visibility.MetricName === 'string'
        );
      }),
    ).toBe(true);

    const reputationStatement = rules[0]?.Statement as Record<string, unknown>;
    expect(reputationStatement).toEqual({
      ManagedRuleGroupStatement: {
        Name: 'AWSManagedRulesAmazonIpReputationList',
        VendorName: 'AWS',
      },
    });
    expect(JSON.stringify(properties)).not.toContain('AWSManagedRulesCommonRuleSet');

    expectRateRule(rules[1], 'LoginPer5Min', stagingConfig.edge.rateLimitsPer5Min.login, {
      path: '/api/v1/auth/login',
    });
    expectRateRule(rules[2], 'ApiPer5Min', stagingConfig.edge.rateLimitsPer5Min.api, {
      path: '/api/',
    });
    expectRateRule(rules[3], 'AllRequestsPer5Min', stagingConfig.edge.rateLimitsPer5Min.all, {});
  });

  it('omits the all-requests rule when its configured limit is null', () => {
    const template = createTemplate(null);
    const acls = Object.values(template.findResources('AWS::WAFv2::WebACL'));
    expect(acls).toHaveLength(1);
    const rules = acls[0]?.Properties.Rules as Array<Record<string, unknown>>;
    expect(rules.map((rule) => rule.Name)).toEqual([
      'AmazonIpReputationList',
      'LoginPer5Min',
      'ApiPer5Min',
    ]);
  });
});

function expectRateRule(
  rule: Record<string, unknown> | undefined,
  name: string,
  limit: number | null,
  scopeDown: { path?: string },
): void {
  expect(rule?.Name).toBe(name);
  const statement = rule?.Statement as {
    RateBasedStatement?: {
      AggregateKeyType?: string;
      EvaluationWindowSec?: number;
      Limit?: number;
      ScopeDownStatement?: {
        ByteMatchStatement?: {
          FieldToMatch?: { UriPath?: Record<string, never> };
          PositionalConstraint?: string;
          SearchString?: string;
          TextTransformations?: Array<{ Priority: number; Type: string }>;
        };
      };
    };
  };
  expect(statement.RateBasedStatement).toMatchObject({
    AggregateKeyType: 'IP',
    EvaluationWindowSec: 300,
    Limit: limit,
  });

  const byteMatch = statement.RateBasedStatement?.ScopeDownStatement?.ByteMatchStatement;
  if (scopeDown.path) {
    expect(byteMatch).toMatchObject({
      FieldToMatch: { UriPath: {} },
      PositionalConstraint: 'STARTS_WITH',
      SearchString: scopeDown.path,
      TextTransformations: [{ Priority: 0, Type: 'LOWERCASE' }],
    });
  } else {
    expect(byteMatch).toBeUndefined();
  }
}
