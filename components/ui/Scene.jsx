import Pup from './Pup';

// The home page's one drawing: a dog out for a run, the sun behind it.
export default function Scene() {
  return (
    <svg className="scene" viewBox="0 0 880 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle className="sun" cx="490" cy="46" r="30" />
      <path className="ground" d="M0 93H880" />
      <Pup x={380} y={6} width={120} height={90} />
    </svg>
  );
}
