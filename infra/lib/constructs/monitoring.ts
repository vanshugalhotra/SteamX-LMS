/**
 * Alert topic and alarms. Each alarm has one runbook entry in docs/operations/runbooks/alarms.md;
 * an alarm nobody can act on does not belong here. Thresholds come from EnvConfig.alarms.
 */
import {
  Duration,
  Size,
  Stack,
  aws_cloudwatch as cloudwatch,
  aws_cloudwatch_actions as actions,
  aws_elasticloadbalancingv2 as elbv2,
  aws_iam as iam,
  aws_logs as logs,
  aws_rds as rds,
  aws_sns as sns,
  aws_sns_subscriptions as subscriptions,
} from 'aws-cdk-lib';
import { Construct } from 'constructs';
import type { EnvConfig } from '../environments/types.js';
import { API_NOT_RUNNING_ALARM, alarmName, apiLogGroupName } from '../naming.js';

const RUNBOOK = 'docs/operations/runbooks/alarms.md';
const FIVE_MINUTES = Duration.minutes(5);

/** The OBS-1 log contract (logging.md): error and fatal mean a human should look. */
export const ERROR_LOG_FILTER_PATTERN = '{ ($.level = "error") || ($.level = "fatal") }';

export interface AlertTopicProps {
  envName: string;
  emails: string[];
}

/**
 * One email list for alarms and the budget. Lives in Foundation so email subscriptions stay confirmed
 * when the App stack is destroyed.
 */
export class AlertTopic extends Construct {
  public readonly topic: sns.Topic;

  constructor(scope: Construct, id: string, props: AlertTopicProps) {
    super(scope, id);
    this.topic = new sns.Topic(this, 'Topic', { topicName: `steamx-${props.envName}-alerts` });
    for (const email of props.emails) {
      this.topic.addSubscription(new subscriptions.EmailSubscription(email));
    }

    // A topic policy replaces SNS's default one, so both publishers are listed, limited to this account.
    this.topic.addToResourcePolicy(
      new iam.PolicyStatement({
        actions: ['sns:Publish'],
        principals: [
          new iam.ServicePrincipal('cloudwatch.amazonaws.com'),
          new iam.ServicePrincipal('budgets.amazonaws.com'),
        ],
        resources: [this.topic.topicArn],
        conditions: { StringEquals: { 'aws:SourceAccount': Stack.of(this).account } },
      }),
    );
  }
}

export interface DatabaseAlarmsProps {
  config: EnvConfig;
  instance: rds.DatabaseInstance;
  topic: sns.ITopic;
}

/** Metrics stop while RDS is stopped; missing data is not breaching so a stopped environment is quiet. */
export class DatabaseAlarms extends Construct {
  constructor(scope: Construct, id: string, props: DatabaseAlarmsProps) {
    super(scope, id);
    const { config, instance, topic } = props;
    const thresholds = config.alarms;

    notify(
      topic,
      instance.metricCPUUtilization({ period: FIVE_MINUTES }).createAlarm(this, 'Cpu', {
        alarmName: alarmName(config.envName, 'db-cpu'),
        alarmDescription: describe(
          `Database CPU above ${thresholds.dbCpuPercent}% for 15 minutes.`,
          'db-cpu',
        ),
        threshold: thresholds.dbCpuPercent,
        evaluationPeriods: 3,
        comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }),
    );

    notify(
      topic,
      instance
        .metricFreeStorageSpace({ period: FIVE_MINUTES, statistic: cloudwatch.Stats.MINIMUM })
        .createAlarm(this, 'FreeStorage', {
          alarmName: alarmName(config.envName, 'db-free-storage'),
          alarmDescription: describe(
            `Database free storage below ${thresholds.dbFreeStorageGb} GB (autoscaling cap ${config.dbMaxAllocatedStorageGb} GB).`,
            'db-free-storage',
          ),
          threshold: Size.gibibytes(thresholds.dbFreeStorageGb).toBytes(),
          evaluationPeriods: 1,
          comparisonOperator: cloudwatch.ComparisonOperator.LESS_THAN_THRESHOLD,
          treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
        }),
    );

    notify(
      topic,
      instance
        .metricDatabaseConnections({ period: FIVE_MINUTES, statistic: cloudwatch.Stats.MAXIMUM })
        .createAlarm(this, 'Connections', {
          alarmName: alarmName(config.envName, 'db-connections'),
          alarmDescription: describe(
            `Database connections above ${thresholds.dbConnections} for 15 minutes.`,
            'db-connections',
          ),
          threshold: thresholds.dbConnections,
          evaluationPeriods: 3,
          comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
          treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
        }),
    );
  }
}

export interface ApiAlarmsProps {
  config: EnvConfig;
  loadBalancer: elbv2.ApplicationLoadBalancer;
  targetGroup: elbv2.ApplicationTargetGroup;
  logGroup: logs.ILogGroup;
  topic: sns.ITopic;
}

export class ApiAlarms extends Construct {
  constructor(scope: Construct, id: string, props: ApiAlarmsProps) {
    super(scope, id);
    const { config, loadBalancer, targetGroup, logGroup, topic } = props;
    const thresholds = config.alarms;
    const logsLink = errorLogsLink(config);

    notify(
      topic,
      targetGroup.metrics
        .httpCodeTarget(elbv2.HttpCodeTarget.TARGET_5XX_COUNT, {
          period: FIVE_MINUTES,
          statistic: cloudwatch.Stats.SUM,
        })
        .createAlarm(this, 'Target5xx', {
          alarmName: alarmName(config.envName, 'api-5xx'),
          alarmDescription: describe(
            `API returned ${thresholds.api5xxPer5Min} or more 5xx responses in 5 minutes.`,
            'api-5xx',
            logsLink,
          ),
          threshold: thresholds.api5xxPer5Min,
          evaluationPeriods: 1,
          comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
          treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
        }),
    );

    // Responses the load balancer makes itself never reach the app, so api-5xx and api-error-logs miss them.
    notify(
      topic,
      loadBalancer.metrics
        .httpCodeElb(elbv2.HttpCodeElb.ELB_5XX_COUNT, {
          period: FIVE_MINUTES,
          statistic: cloudwatch.Stats.SUM,
        })
        .createAlarm(this, 'LoadBalancer5xx', {
          alarmName: alarmName(config.envName, 'alb-5xx'),
          alarmDescription: describe(
            `Load balancer returned ${thresholds.loadBalancer5xxPer5Min} or more of its own 5xx in 5 minutes.`,
            'alb-5xx',
            logsLink,
          ),
          threshold: thresholds.loadBalancer5xxPer5Min,
          evaluationPeriods: 1,
          comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
          treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
        }),
    );

    // The listener's default 403 answers any request without the X-Origin-Verify header. If CloudFront
    // and the listener disagree on the secret, every API call ends here while targets look healthy.
    notify(
      topic,
      loadBalancer.metrics
        .httpCodeElb(elbv2.HttpCodeElb.ELB_4XX_COUNT, {
          period: FIVE_MINUTES,
          statistic: cloudwatch.Stats.SUM,
        })
        .createAlarm(this, 'LoadBalancer4xx', {
          alarmName: alarmName(config.envName, 'alb-4xx'),
          alarmDescription: describe(
            `Load balancer returned ${thresholds.loadBalancer4xxPer5Min} or more of its own 4xx in 5 minutes.`,
            'alb-4xx',
            logsLink,
          ),
          threshold: thresholds.loadBalancer4xxPer5Min,
          evaluationPeriods: 1,
          comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
          treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
        }),
    );

    // Container Insights is off, so ECS publishes no running-task count. Healthy ALB targets are the
    // same symptom and also catch a task that runs but fails its health check. Five one-minute
    // periods let a single self-healing restart pass; a crash loop stays at zero and alarms.
    // Missing data is breaching so a fully stopped service still alarms.
    notify(
      topic,
      targetGroup.metrics
        .healthyHostCount({ period: Duration.minutes(1), statistic: cloudwatch.Stats.MINIMUM })
        .createAlarm(this, 'NotRunning', {
          alarmName: alarmName(config.envName, API_NOT_RUNNING_ALARM),
          alarmDescription: describe(
            `Fewer than ${config.apiScaling.minTasks} healthy API task(s) for 5 minutes.`,
            API_NOT_RUNNING_ALARM,
            logsLink,
          ),
          threshold: config.apiScaling.minTasks,
          evaluationPeriods: 5,
          comparisonOperator: cloudwatch.ComparisonOperator.LESS_THAN_THRESHOLD,
          treatMissingData: cloudwatch.TreatMissingData.BREACHING,
        }),
    );

    const errorLines = new logs.MetricFilter(this, 'ErrorLogFilter', {
      logGroup,
      filterPattern: logs.FilterPattern.literal(ERROR_LOG_FILTER_PATTERN),
      metricNamespace: `SteamX/${config.envName}`,
      metricName: 'ApiErrorLogLines',
      metricValue: '1',
    });
    notify(
      topic,
      errorLines
        .metric({ period: FIVE_MINUTES, statistic: cloudwatch.Stats.SUM })
        .createAlarm(this, 'ErrorLogs', {
          alarmName: alarmName(config.envName, 'api-error-logs'),
          alarmDescription: describe(
            `API logged ${thresholds.appErrorLinesPer5Min} or more error/fatal lines in 5 minutes.`,
            'api-error-logs',
            logsLink,
          ),
          threshold: thresholds.appErrorLinesPer5Min,
          evaluationPeriods: 1,
          comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
          treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
        }),
    );
  }
}

/** Alarm and recovery both email, so the team knows when to stop looking. */
function notify(topic: sns.ITopic, alarm: cloudwatch.Alarm): void {
  const action = new actions.SnsAction(topic);
  alarm.addAlarmAction(action);
  alarm.addOkAction(action);
}

/** The description is the first line of the alarm email, so it points at the runbook entry. */
function describe(summary: string, anchor: string, logsLink?: string): string {
  const runbook = `${summary} Runbook: ${RUNBOOK}#${anchor}`;
  return logsLink ? `${runbook} Error logs: ${logsLink}` : runbook;
}

/**
 * Console link to the API log group showing only error/fatal lines of the last 3 hours, so the alarm
 * email leads straight to the cause. The console reads its URL fragment with "$" instead of "%", and
 * the log group and filter values are encoded twice. Brackets and quotes are encoded too, because
 * mail clients end a clickable link at them.
 */
export function errorLogsLink(config: EnvConfig): string {
  const encodeAll = (value: string) =>
    encodeURIComponent(value).replace(
      /[()'!*~]/g,
      (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
    );
  const fragmentValue = (value: string) => encodeAll(encodeAll(value)).replaceAll('%', '$');
  const logGroup = fragmentValue(apiLogGroupName(config.envName));
  const filter = fragmentValue(ERROR_LOG_FILTER_PATTERN);
  const threeHoursMs = Duration.hours(3).toMilliseconds();
  return (
    `https://${config.region}.console.aws.amazon.com/cloudwatch/home?region=${config.region}` +
    `#logsV2:log-groups/log-group/${logGroup}/log-events$3FfilterPattern$3D${filter}$26start$3D-${threeHoursMs}`
  );
}
