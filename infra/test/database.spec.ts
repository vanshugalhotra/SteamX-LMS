import { App, Stack, aws_ec2 as ec2, aws_logs as logs } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it, vi } from 'vitest';
import { Database } from '../lib/constructs/database.js';

vi.setConfig({ testTimeout: 30000 });

describe('Database', () => {
  it('retains and protects the instance when retainOnDelete is true', () => {
    const stack = new Stack(new App(), 'ProtectedDatabaseStack');
    const vpc = new ec2.Vpc(stack, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [{ name: 'isolated', subnetType: ec2.SubnetType.PRIVATE_ISOLATED }],
    });
    const securityGroup = new ec2.SecurityGroup(stack, 'DatabaseSecurityGroup', { vpc });
    new Database(stack, 'Database', {
      vpc,
      securityGroup,
      instanceType: 't4g.micro',
      multiAz: false,
      backupRetentionDays: 1,
      backupWindowUtc: '19:00-19:30',
      finalSnapshotOnDelete: false,
      maxAllocatedStorageGb: 25,
      logRetention: logs.RetentionDays.ONE_MONTH,
      retainOnDelete: true,
    });

    const instances = Object.values(
      Template.fromStack(stack).findResources('AWS::RDS::DBInstance'),
    );
    expect(instances).toHaveLength(1);
    expect(instances[0]).toMatchObject({
      DeletionPolicy: 'Retain',
      Properties: { DeletionProtection: true },
    });
  });

  it('takes a final snapshot on delete when finalSnapshotOnDelete is true', () => {
    const stack = new Stack(new App(), 'SnapshotDatabaseStack');
    const vpc = new ec2.Vpc(stack, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [{ name: 'isolated', subnetType: ec2.SubnetType.PRIVATE_ISOLATED }],
    });
    const securityGroup = new ec2.SecurityGroup(stack, 'DatabaseSecurityGroup', { vpc });
    new Database(stack, 'Database', {
      vpc,
      securityGroup,
      instanceType: 't4g.micro',
      multiAz: false,
      backupRetentionDays: 14,
      backupWindowUtc: '18:00-18:30',
      finalSnapshotOnDelete: true,
      maxAllocatedStorageGb: 25,
      logRetention: logs.RetentionDays.ONE_MONTH,
      retainOnDelete: true,
    });

    const instances = Object.values(
      Template.fromStack(stack).findResources('AWS::RDS::DBInstance'),
    );
    expect(instances[0]).toMatchObject({
      DeletionPolicy: 'Snapshot',
      Properties: {
        DeletionProtection: true,
        BackupRetentionPeriod: 14,
        PreferredBackupWindow: '18:00-18:30',
      },
    });
  });

  it('deletes the instance when retainOnDelete is false', () => {
    const stack = new Stack(new App(), 'StagingDatabaseStack');
    const vpc = new ec2.Vpc(stack, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [{ name: 'isolated', subnetType: ec2.SubnetType.PRIVATE_ISOLATED }],
    });
    const securityGroup = new ec2.SecurityGroup(stack, 'DatabaseSecurityGroup', { vpc });
    new Database(stack, 'Database', {
      vpc,
      securityGroup,
      instanceType: 't4g.micro',
      multiAz: false,
      backupRetentionDays: 1,
      backupWindowUtc: '19:00-19:30',
      finalSnapshotOnDelete: false,
      maxAllocatedStorageGb: 25,
      logRetention: logs.RetentionDays.ONE_MONTH,
      retainOnDelete: false,
    });

    const instances = Object.values(
      Template.fromStack(stack).findResources('AWS::RDS::DBInstance'),
    );
    expect(instances).toHaveLength(1);
    expect(instances[0]).toMatchObject({
      DeletionPolicy: 'Delete',
      Properties: {
        DeletionProtection: false,
        DeleteAutomatedBackups: true,
      },
    });
  });

  it('exports PostgreSQL logs with slow statements, without bind values, to a log group it owns', () => {
    const stack = new Stack(new App(), 'LoggingDatabaseStack');
    const vpc = new ec2.Vpc(stack, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [{ name: 'isolated', subnetType: ec2.SubnetType.PRIVATE_ISOLATED }],
    });
    const securityGroup = new ec2.SecurityGroup(stack, 'DatabaseSecurityGroup', { vpc });
    new Database(stack, 'Database', {
      vpc,
      securityGroup,
      instanceType: 't4g.micro',
      multiAz: true,
      backupRetentionDays: 1,
      backupWindowUtc: '19:00-19:30',
      finalSnapshotOnDelete: false,
      maxAllocatedStorageGb: 25,
      logRetention: logs.RetentionDays.ONE_MONTH,
      retainOnDelete: false,
    });
    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::RDS::DBInstance', {
      MultiAZ: true,
      EnableCloudwatchLogsExports: ['postgresql'],
    });
    template.hasResourceProperties('AWS::RDS::DBParameterGroup', {
      Parameters: {
        'rds.force_ssl': '1',
        log_min_duration_statement: '1000',
        log_parameter_max_length: '0',
      },
    });
    template.hasResourceProperties('AWS::Logs::LogGroup', {
      LogGroupName: '/aws/rds/instance/steamx/postgresql',
      RetentionInDays: 30,
    });
    // RDS must not create the group itself first, or CloudFormation fails on the name.
    const [instance] = Object.values(template.findResources('AWS::RDS::DBInstance'));
    expect(instance?.DependsOn).toEqual(
      expect.arrayContaining([expect.stringMatching(/PostgresLogGroup/)]),
    );
  });
});
