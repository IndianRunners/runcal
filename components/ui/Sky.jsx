import Pup from './Pup';

// One cloud, flat underneath, with a cool shadow along its base.
const Cloud = ({ x, y, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className="cloud" d="M8 60C-6 60-4 38 14 38 12 18 36 10 46 22 54-2 92-2 98 22c20-8 34 8 28 20 16 0 18 18 2 18z" />
    <path className="cloud-2" d="M8 60C0 60-2 53 2 47c10 6 24 2 32 4 14 4 26-4 42 0 16 3 30-6 58-1 2 5-1 10-6 10z" />
  </g>
);

// Behind the top of every page: a painted sky that drifts.
export function Sky() {
  return (
    <div className="sky" aria-hidden="true">
      <svg viewBox="0 0 1440 360" preserveAspectRatio="xMidYMin slice">
        <g className="sky-slow"><Cloud x={90} y={92} s={1.1} /><Cloud x={1130} y={70} s={1.5} /></g>
        <g className="sky-fast"><Cloud x={-40} y={210} s={0.7} /><Cloud x={1330} y={230} s={0.8} /></g>
      </svg>
    </div>
  );
}

// Hills that repeat every 880, drawn twice over so the loop has no seam.
const hills = (base, a, b, n) => `M0 200${Array.from({ length: 89 }, (_, i) => { const t = (i * 20 * Math.PI * 2) / 880; return `L${i * 20} ${(base - a * Math.sin(t * n) - b * Math.sin(t * (n + 1) + 1)).toFixed(1)}`; }).join('')}V200Z`;
const FAR = hills(132, 20, 12, 1), MID = hills(154, 11, 8, 2);
const PETALS = [[70, 0, 9], [190, 3, 11], [330, 6, 10], [450, 1.5, 12], [560, 5, 9], [700, 2.4, 11], [820, 7, 10]];

// The home page's window on the world: a run at golden hour, gulmohar petals in the wind.
export function Scene() {
  return (
    <svg className="scene" viewBox="0 0 880 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle className="sun-2" cx="700" cy="78" r="58" /><circle className="sun" cx="700" cy="78" r="38" />
      <g className="sky-slow"><Cloud x={560} y={18} s={0.8} /><Cloud x={770} y={52} s={0.6} /></g>
      <path className="hill-far roll-far" d={FAR} /><path className="hill-mid roll-mid" d={MID} />
      <path className="road" d="M0 178H880V200H0Z" /><path className="road-line roll-road" d="M0 189H1760" />
      <g className="gust"><path d="M420 118h44" /><path d="M400 136h58" /><path d="M428 154h30" /></g>
      <Pup x={470} y={88} width={134} height={100} />
      {PETALS.map(([x, delay, dur]) => <path key={x} className="petal" style={{ animationDelay: `${-delay}s`, animationDuration: `${dur}s` }} d={`M${x} -10c5-6 12-4 12 1 0 6-7 8-12 5z`} />)}
    </svg>
  );
}
