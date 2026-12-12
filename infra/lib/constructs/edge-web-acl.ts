import { aws_wafv2 as wafv2 } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import type { EnvConfig } from '../environments/types.js';

export class EdgeWebAcl extends Construct {
  public readonly webAclArn: string;

  constructor(scope: Construct, id: string, config: EnvConfig) {
    super(scope, id);

    const visibilityConfig = (metricName: string): wafv2.CfnWebACL.VisibilityConfigProperty => ({
      cloudWatchMetricsEnabled: true,
      metricName,
      sampledRequestsEnabled: true,
    });
    const rules: wafv2.CfnWebACL.RuleProperty[] = [
      {
        name: 'AmazonIpReputationList',
        priority: 0,
        statement: {
          managedRuleGroupStatement: {
            name: 'AWSManagedRulesAmazonIpReputationList',
            vendorName: 'AWS',
          },
        },
        overrideAction: { none: {} },
        visibilityConfig: visibilityConfig('SteamxAmazonIpReputationList'),
      },
      {
        name: 'LoginPer5Min',
        priority: 1,
        statement: {
          rateBasedStatement: {
            aggregateKeyType: 'IP',
            evaluationWindowSec: 300,
            limit: config.edge.rateLimitsPer5Min.login,
            scopeDownStatement: {
              byteMatchStatement: {
                fieldToMatch: { uriPath: {} },
                positionalConstraint: 'STARTS_WITH',
                searchString: '/api/v1/auth/login',
                textTransformations: [{ priority: 0, type: 'LOWERCASE' }],
              },
            },
          },
        },
        action: { block: {} },
        visibilityConfig: visibilityConfig('SteamxLoginPer5Min'),
      },
      {
        name: 'ApiPer5Min',
        priority: 2,
        statement: {
          rateBasedStatement: {
            aggregateKeyType: 'IP',
            evaluationWindowSec: 300,
            limit: config.edge.rateLimitsPer5Min.api,
            scopeDownStatement: {
              byteMatchStatement: {
                fieldToMatch: { uriPath: {} },
                positionalConstraint: 'STARTS_WITH',
                searchString: '/api/',
                textTransformations: [{ priority: 0, type: 'LOWERCASE' }],
              },
            },
          },
        },
        action: { block: {} },
        visibilityConfig: visibilityConfig('SteamxApiPer5Min'),
      },
    ];

    if (config.edge.rateLimitsPer5Min.all !== null) {
      rules.push({
        name: 'AllRequestsPer5Min',
        priority: 3,
        statement: {
          rateBasedStatement: {
            aggregateKeyType: 'IP',
            evaluationWindowSec: 300,
            limit: config.edge.rateLimitsPer5Min.all,
          },
        },
        action: { block: {} },
        visibilityConfig: visibilityConfig('SteamxAllRequestsPer5Min'),
      });
    }

    const webAcl = new wafv2.CfnWebACL(this, 'WebAcl', {
      name: `steamx-${config.envName}-edge-protection`,
      scope: 'CLOUDFRONT',
      defaultAction: { allow: {} },
      visibilityConfig: visibilityConfig('SteamxEdgeProtection'),
      rules,
    });

    this.webAclArn = webAcl.attrArn;
  }
}
