import { CfnResource, Duration, RemovalPolicy } from 'aws-cdk-lib';
import {
  aws_ec2 as ec2,
  aws_logs as logs,
  aws_rds as rds,
  aws_secretsmanager as secretsmanager,
} from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { DB_INSTANCE_IDENTIFIER } from '../naming.js';

export interface DatabaseProps {
  vpc: ec2.IVpc;
  securityGroup: ec2.ISecurityGroup;
  instanceType: string;
  multiAz: boolean;
  backupRetentionDays: number;
  backupWindowUtc: string;
  finalSnapshotOnDelete: boolean;
  maxAllocatedStorageGb: number;
  retainOnDelete: boolean;
  logRetention: logs.RetentionDays;
}

/** Same in every environment. 20:00 UTC is 01:30 IST; each env's dbBackupWindowUtc must not overlap it. */
const MAINTENANCE_WINDOW_UTC = 'sun:20:00-sun:20:30';
/** Statements slower than this are written to the PostgreSQL log (matches the app's SLOW_QUERY_MS). */
const SLOW_STATEMENT_MS = 1000;

// Deletion protection blocks a stack delete first; if it is turned off, SNAPSHOT keeps a final copy.
function removalPolicy(props: DatabaseProps): RemovalPolicy {
  if (props.finalSnapshotOnDelete) return RemovalPolicy.SNAPSHOT;
  return props.retainOnDelete ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;
}

export class Database extends Construct {
  public readonly instance: rds.DatabaseInstance;
  public readonly secret: secretsmanager.ISecret;

  constructor(scope: Construct, id: string, props: DatabaseProps) {
    super(scope, id);

    const engine = rds.DatabaseInstanceEngine.postgres({
      version: rds.PostgresEngineVersion.VER_18,
    });
    const parameterGroup = new rds.ParameterGroup(this, 'ParameterGroup', {
      engine,
      parameters: {
        'rds.force_ssl': '1',
        log_min_duration_statement: String(SLOW_STATEMENT_MS),
        // Bind values can hold personal data; log the statement shape only.
        log_parameter_max_length: '0',
      },
    });

    // Created here so retention and removal follow the environment; RDS would otherwise create it
    // with no expiry on the first export.
    const postgresLogGroup = new logs.LogGroup(this, 'PostgresLogGroup', {
      logGroupName: `/aws/rds/instance/${DB_INSTANCE_IDENTIFIER}/postgresql`,
      retention: props.logRetention,
      removalPolicy: props.retainOnDelete ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    this.instance = new rds.DatabaseInstance(this, 'Instance', {
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [props.securityGroup],
      engine,
      instanceType: new ec2.InstanceType(props.instanceType),
      instanceIdentifier: DB_INSTANCE_IDENTIFIER,
      databaseName: 'steamx',
      credentials: rds.Credentials.fromGeneratedSecret('steamx_owner', {
        excludeCharacters: ' %+~#$&*()|[]{}:;<>?!\'/@"\\=`',
      }),
      parameterGroup,
      cloudwatchLogsExports: ['postgresql'],
      multiAz: props.multiAz,
      publiclyAccessible: false,
      storageType: rds.StorageType.GP3,
      allocatedStorage: 20,
      maxAllocatedStorage: props.maxAllocatedStorageGb,
      storageEncrypted: true,
      autoMinorVersionUpgrade: true,
      backupRetention: Duration.days(props.backupRetentionDays),
      preferredBackupWindow: props.backupWindowUtc,
      preferredMaintenanceWindow: MAINTENANCE_WINDOW_UTC,
      deletionProtection: props.retainOnDelete,
      deleteAutomatedBackups: !props.retainOnDelete,
      removalPolicy: removalPolicy(props),
    });

    // Only the instance enables exports; a construct-level dependency would also touch its secret and subnet group.
    (this.instance.node.defaultChild as CfnResource).addResourceDependency(
      postgresLogGroup.node.defaultChild as CfnResource,
    );

    if (!this.instance.secret) {
      throw new Error('Generated RDS credentials secret was not attached to the instance.');
    }
    this.secret = this.instance.secret;
  }
}
