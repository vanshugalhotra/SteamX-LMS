/**
 * The full-page picture on the sign-in pages: explorers in a hot-air balloon at dawn. The land is all in
 * brand blues, so the balloon is the only thing in the logo's colours. Decorative.
 */
interface PlaceProps {
  x: number;
  y: number;
  scale?: number;
}

function place({ x, y, scale = 1 }: PlaceProps) {
  return `translate(${String(x)} ${String(y)}) scale(${String(scale)})`;
}

/**
 * The stripes, from right to left. Each is drawn from the balloon's left edge to its own right edge, so
 * the next one covers the rest. `edge` is that right edge at the widest point.
 */
const STRIPES = [
  { edge: 156, fill: 'fill-logo-blue' },
  { edge: 138, fill: 'fill-logo-cyan' },
  { edge: 94, fill: 'fill-logo-yellow' },
  { edge: 33, fill: 'fill-logo-orange' },
  { edge: -33, fill: 'fill-logo-red' },
  { edge: -94, fill: 'fill-logo-magenta' },
  { edge: -138, fill: 'fill-logo-purple' },
];

/** One side of the balloon from the crown down to the mouth. */
function side(edge: number) {
  const at = (part: number) => (edge * part).toFixed(1);
  return `C${at(0.64)} -160 ${at(1)} -88 ${at(1)} -8C${at(1)} 70 ${at(0.62)} 118 ${at(0.24)} 176`;
}

/** The same line, from the mouth up to the crown. */
function sideUp(edge: number) {
  const at = (part: number) => (edge * part).toFixed(1);
  return `C${at(0.62)} 118 ${at(1)} 70 ${at(1)} -8C${at(1)} -88 ${at(0.64)} -160 0 -160`;
}

/** x, y and length. */
const CLOUDS = [
  [40, 168, 150],
  [-20, 190, 130],
  [690, 120, 170],
  [760, 142, 150],
  [640, 164, 90],
  [1380, 110, 160],
  [1470, 132, 190],
];

/** x, y (foot) and size of the trees on the nearest ridge. */
const PINES: [number, number, number][] = [
  [18, 812, 1.25],
  [62, 806, 0.95],
  [98, 806, 1.4],
  [150, 808, 1],
  [188, 812, 0.72],
  [612, 872, 0.7],
  [644, 872, 1],
  [686, 872, 0.8],
  [1452, 836, 0.9],
  [1492, 824, 1.3],
  [1542, 812, 1],
  [1584, 800, 1.45],
];

function Balloon(props: PlaceProps) {
  return (
    <g transform={place(props)}>
      <g className="auth-float">
        {STRIPES.map(({ edge, fill }) => (
          <path key={fill} d={`M0 -160${side(edge)}L-37.4 176${sideUp(-156)}Z`} className={fill} />
        ))}
        {/* Each panel bulges: its side away from the sun is darker. */}
        {STRIPES.map(({ edge, fill }, index) => {
          const left = STRIPES[index + 1]?.edge ?? -156;
          return (
            <path
              key={fill}
              d={`M0 -160${side(left)}L${String((left + edge) * 0.12)} 176${sideUp((left + edge) / 2)}Z`}
              className="fill-secondary opacity-10"
            />
          );
        })}
        <path d="M-37 168h74l-4 18h-66z" className="fill-secondary" />

        <path
          d="M-31 186l9 50M31 186l-9 50M-10 186l2 50M10 186l-2 50"
          strokeWidth="1.8"
          className="stroke-secondary"
        />
        <path d="M0 192c6 8 7 13 0 20-7-7-6-12 0-20z" className="fill-yellow-500" />
        {/* Two explorers, one at a telescope */}
        <g className="fill-secondary">
          <circle cx="-10" cy="222" r="6" />
          <path d="M-20 242v-4q0-9 10-9t10 9v4z" />
          <circle cx="10" cy="225" r="5.5" />
          <path d="M1 242v-3q0-8 9-8t9 8v3z" />
          <path d="M15 222l25-10 2.5 6-25 10z" />
        </g>
        <path d="M-25 238h50l-4 31q-1 5-6 5h-30q-5 0-6-5z" className="fill-coral-700" />
        <path d="M-23 249h46M-22 260h44" strokeWidth="1.8" className="stroke-coral-300" />
        <rect x="-28" y="235" width="56" height="6" rx="3" className="fill-coral-900" />
      </g>
    </g>
  );
}

function FarBalloon(props: PlaceProps) {
  return (
    <g transform={place(props)}>
      <path d={`M0 -160${side(156)}L-37.4 176${sideUp(-156)}Z`} className="fill-blue-500" />
      <path d={`M0 -160${side(60)}L-14.4 176${sideUp(-60)}Z`} className="fill-blue-300" />
      <path d="M-26 176l8 50M26 176l-8 50" strokeWidth="4" className="stroke-blue-500" />
      <rect x="-22" y="226" width="44" height="34" rx="6" className="fill-blue-500" />
    </g>
  );
}

function Turbine({ angle, ...props }: PlaceProps & { angle: number }) {
  return (
    <g transform={place(props)} className="fill-white">
      <path d="M-2.5 0l1.5-110h2l1.5 110z" />
      <g transform={`translate(0 -110) rotate(${String(angle)})`}>
        <path d="M-1.5 0L0-56 3-6z" />
        <path d="M-1.5 0L0-56 3-6z" transform="rotate(120)" />
        <path d="M-1.5 0L0-56 3-6z" transform="rotate(240)" />
        <circle r="3.5" />
      </g>
    </g>
  );
}

/** Stands on the ridge, in its colour, with a light on. */
function Observatory(props: PlaceProps) {
  return (
    <g transform={place(props)}>
      <path d="M12-62l38-32 7 9-38 32z" className="fill-primary" />
      <path d="M-36-40a36 36 0 0 1 72 0z" className="fill-white" />
      <path d="M2-40c1-16 6-27 15-33l10 7c-8 7-12 15-12 26z" className="fill-primary" />
      <path d="M-32-36h64V14h-64z" className="fill-blue-100" />
      <path d="M-32-36h22V14h-22z" className="fill-blue-200" />
      <rect x="-40" y="-41" width="80" height="6" rx="3" className="fill-primary" />
      <path d="M-5 14v-20a7 7 0 0 1 14 0v20z" className="fill-yellow-500" />
    </g>
  );
}

export function AuthScene({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMinYMax slice"
      aria-hidden="true"
      className={className}
    >
      {/* Dawn: rings of light around the sun */}
      <rect width="1600" height="900" className="fill-blue-200" />
      <circle cx="700" cy="560" r="640" className="fill-blue-100" />
      <circle cx="700" cy="560" r="410" className="fill-coral-100" />
      <circle cx="700" cy="560" r="250" className="fill-yellow-100" />
      <circle cx="700" cy="560" r="112" className="fill-yellow-300" />

      {/* Thin clouds */}
      <g className="auth-drift fill-white">
        {CLOUDS.map(([x, y, width]) => (
          <rect key={`${String(x)}-${String(y)}`} x={x} y={y} width={width} height="16" rx="8" />
        ))}
      </g>

      <FarBalloon x={790} y={360} scale={0.2} />
      <FarBalloon x={150} y={420} scale={0.13} />

      {/* Far mountains, lit from the sun's side */}
      <path
        d="M0 600l96-76 84 62 170-132 150 128 90 54 130-20 150-110 130 96 110-66 190-132 170 130 130-60v260H0z"
        className="fill-purple-300"
      />
      <path
        d="M350 454l150 128 90 54 60 90H470l-50-92-46-40-34-20 10-36zM96 524l84 62 70 120H170l-50-82-22-52zM870 506l-150 110-60 110h120l50-120 24-22zM1300 404l-190 132-90 190h130l94-160 50-40z"
        className="fill-purple-200"
      />

      <Turbine x={70} y={664} angle={12} />
      <Turbine x={136} y={668} scale={0.86} angle={48} />
      <Turbine x={194} y={676} scale={0.74} angle={80} />
      <path
        d="M0 640c120-22 250 50 400 56s250-44 390-40 260 76 420 46 260-82 390-72v270H0z"
        className="fill-blue-300"
      />
      <Observatory x={762} y={648} />
      <path
        d="M0 718c170-38 300 30 470 34s300-60 500-34 360 70 630 0v182H0z"
        className="fill-blue-500"
      />
      <path
        d="M0 776c160-40 300 20 470 50s330-10 510-22 380 40 620-46v142H0z"
        className="fill-primary"
      />
      <g className="fill-primary-dark">
        {PINES.map(([x, y, scale]) => (
          <path
            key={x}
            transform={place({ x, y, scale })}
            d="M0-98l15 30h-7l15 27h-9L32-8H4V30h-8V-8h-28l18-33h-9l15-27h-7z"
          />
        ))}
        <path d="M0 814c150-26 290 6 440 44s260 10 400 14 480 16 760-78v106H0z" />
      </g>

      <Balloon x={430} y={318} scale={1.2} />
    </svg>
  );
}
