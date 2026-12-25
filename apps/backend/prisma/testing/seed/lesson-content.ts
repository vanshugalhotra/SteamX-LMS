/** Lesson bodies in the shape the content API accepts. Together they use every block type and rich-text node. */
import { ASSET } from './assets.js';
import { seedId } from './support.js';

type Node = Record<string, unknown>;
type Block = Record<string, unknown>;

let blockNumber = 1_001;
const block = (type: string, content: Node, rest: Node = {}): Block => ({
  id: seedId(blockNumber++),
  type,
  content,
  ...rest,
});

const text = (value: string, ...marks: Node[]): Node => ({
  type: 'text',
  text: value,
  ...(marks.length > 0 ? { marks } : {}),
});
const mark = (type: string, attrs?: Node): Node => ({ type, ...(attrs ? { attrs } : {}) });
const node = (type: string, content: Node[], attrs?: Node): Node => ({
  type,
  ...(attrs ? { attrs } : {}),
  content,
});
const paragraph = (...content: (string | Node)[]): Node =>
  node(
    'paragraph',
    content.map((part) => (typeof part === 'string' ? text(part) : part)),
  );
const heading = (level: number, value: string): Node => node('heading', [text(value)], { level });
const list = (type: 'bulletList' | 'orderedList', items: string[]): Node =>
  node(
    type,
    items.map((item) => node('listItem', [paragraph(item)])),
  );
const tableRow = (type: 'tableHeader' | 'tableCell', cells: string[]): Node =>
  node(
    'tableRow',
    cells.map((cell) => node(type, [paragraph(cell)])),
  );
const doc = (...content: Node[]): Node => ({ format: 'tiptap', doc: { type: 'doc', content } });

const richText = (...content: Node[]): Block => block('RICH_TEXT', doc(...content));

export const lineFollowerContent: Block[] = [
  richText(
    heading(1, 'Follow the line'),
    node(
      'callout',
      [paragraph('Build a robot that follows a black line using two light sensors.')],
      { variant: 'objective' },
    ),
    paragraph(
      'A robot follows ',
      text('instructions', mark('bold')),
      ' from its program and ',
      text('sensor inputs', mark('highlight', { color: 'yellow' })),
      '.',
    ),
    list('orderedList', [
      'Attach both sensors.',
      'Connect the motors.',
      'Test on a straight line.',
    ]),
  ),
  block(
    'IMAGE',
    {
      alt: 'A labeled robot arm diagram',
      caption: 'Identify each joint and motor.',
      size: 'medium',
    },
    { assetId: ASSET.robotArmImage },
  ),
  block(
    'VIDEO',
    { caption: 'Watch the robot follow a track.', size: 'full' },
    { assetId: ASSET.lineFollowerVideo },
  ),
  block(
    'PDF',
    { caption: 'Use the build guide during the lab.', display: 'card' },
    { assetId: ASSET.buildGuidePdf },
  ),
  block('ACCORDION', {
    title: 'Hint: the robot turns too far',
    body: doc(paragraph('Lower the motor speed before you change the sensor distance.')),
    variant: 'hint',
  }),
  block(
    'TWO_COLUMN',
    { split: '67-33', gap: 'medium' },
    {
      columns: [
        richText(paragraph('A sensor detects the line and sends input to the controller.')),
        block(
          'IMAGE',
          { alt: 'Two sensors placed on each side of a line' },
          { assetId: ASSET.sensorImage },
        ),
      ],
    },
  ),
];

export const firstProgramContent: Block[] = [
  richText(
    heading(2, 'Move forward, then stop'),
    node('codeBlock', [text('motor.forward(speed=50)\nsleep(2)\nmotor.stop()')], {
      language: 'python',
    }),
    node('callout', [paragraph('Keep one hand near the power switch.')], { variant: 'warning' }),
    heading(3, 'Commands'),
    node('table', [
      tableRow('tableHeader', ['Command', 'What it does']),
      tableRow('tableCell', ['motor.forward', 'Drives both wheels']),
      tableRow('tableCell', ['motor.stop', 'Stops both wheels']),
    ]),
    heading(3, 'Before you run it'),
    node('taskList', [
      node('taskItem', [paragraph('Battery is charged')], { checked: true }),
      node('taskItem', [paragraph('Wheels are off the table')], { checked: false }),
    ]),
    { type: 'horizontalRule' },
    node('blockquote', [paragraph('Small tests find big mistakes.')]),
    paragraph(
      'Read more at ',
      text('python.org', mark('link', { href: 'https://www.python.org' })),
      '.',
    ),
  ),
  block('ACCORDION', {
    title: 'Think like an engineer',
    body: doc(paragraph('How could you make the robot drive in a square?')),
  }),
];

export const calibrateContent: Block[] = [
  richText(
    heading(2, 'Why calibrate?'),
    paragraph('Every room has different light, so the same sensor reads different numbers.'),
    list('bulletList', ['Read the value over white paper.', 'Read the value over the black line.']),
  ),
  block('PDF', { display: 'viewer' }, { assetId: ASSET.buildGuidePdf }),
];

/** A one-paragraph body for lessons that only need to be readable. */
export const shortContent = (value: string): Block[] => [richText(paragraph(value))];
