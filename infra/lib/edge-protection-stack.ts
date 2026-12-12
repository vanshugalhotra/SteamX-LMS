import { Stack, Tags } from 'aws-cdk-lib';
import type { StackProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { EdgeWebAcl } from './constructs/edge-web-acl.js';
import type { EnvConfig } from './environments/types.js';

export class EdgeProtectionStack extends Stack {
  public readonly webAclArn: string;

  constructor(scope: Construct, id: string, config: EnvConfig, props: StackProps = {}) {
    super(scope, id, props);

    Tags.of(this).add('project', 'steamx');
    Tags.of(this).add('environment', config.envName);

    const webAcl = new EdgeWebAcl(this, 'EdgeProtection', config);
    this.webAclArn = webAcl.webAclArn;
  }
}
