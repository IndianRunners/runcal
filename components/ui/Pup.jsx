// RunCal's Indie. mood: running, ready, waiting or asleep. box: x, y, width and height when it sits inside a bigger drawing.
export default function Pup({ mood = 'running', band = 'var(--accent)', ...box }) {
  return (
  <svg className={`pup pup-${mood}`} viewBox="0 0 200 150" aria-hidden="true" {...box}>
    <ellipse className="dog-shade" cx="98" cy="137" rx="62" ry="5" />
    {mood === 'asleep' ? (
      <g className="dog-breath">
        <path className="fur" d="M36 134c-8-34 18-58 58-58 42 0 72 22 70 58z" />
        <path className="fur-2" d="M36 134c-4-14 4-26 20-26 20 0 28 12 48 14 14 1 22 5 22 12z" />
        <path className="fur" d="M112 134c-4-22 10-36 30-36 18 0 34 12 36 26 1 7-4 10-12 10z" />
        <path className="ear" d="M124 106c-8-10-6-20 0-24 8 4 14 12 14 20z" />
        <path className="line" d="M146 118c4 4 9 4 13 0" /><circle className="dark" cx="177" cy="123" r="4.5" />
        <path d="M113 126c3-8 6-13 11-19" stroke={band} strokeWidth="7" fill="none" strokeLinecap="round" />
        <g className="dog-z"><text x="158" y="80">z</text><text x="170" y="62">z</text><text x="184" y="42">z</text></g>
      </g>
    ) : (
      <g className="dog-body">
        <path className="tail" d="M52 74C30 70 22 50 34 40c10-8 22 0 18 10" />
        <g className="leg far a"><path d="M66 90l-4 24-4 19h9" /></g><g className="leg far b"><path d="M122 90l4 22-2 21h9" /></g>
        <path className="fur" d="M48 80c0-16 14-22 34-22h40c14 0 22 8 22 20 0 16-12 24-26 23-16-1-26-5-42 1-16 5-28-4-28-22z" />
        <path className="fur-2" d="M78 101c14-5 26-1 40 0 14 1 24-6 26-18-12 9-46 10-66 18z" />
        <g className="leg a"><path d="M60 88l-6 24 2 21h9" /></g><g className="leg b"><path d="M130 88l-2 24 2 21h9" /></g>
        <g className="dog-head">
          <path className="fur" d="M118 74c0-10 4-34 26-38 18-3 28 8 30 16l12 6c4 2 3 12-4 14-12 4-20 4-26 6-4 12-14 16-24 14-10-3-14-10-14-18z" />
          <path className="ear" d="M134 42c-6-14-4-24 0-30 9 6 14 16 14 26z" /><path className="ear" d="M150 37c0-12 4-20 9-25 6 8 7 18 4 28z" />
          <path className="fur-2" d="M162 64c8-2 14-4 24-4 1 8-1 11-6 12-8 3-14 3-20 4z" />
          <circle className="dark" cx="158" cy="53" r="3.6" /><circle cx="159.2" cy="51.8" r="1.2" fill="#fff" /><circle className="dark" cx="185" cy="59" r="4.5" />
          <path className="tongue" d="M168 73c1 9 3 13 7 12 4 0 4-8 3-14z" />
          <path d="M119 72c6 8 14 13 24 15" stroke={band} strokeWidth="7" fill="none" strokeLinecap="round" /><circle cx="133" cy="88" r="5" fill="#f4c542" stroke="#b98a14" />
        </g>
      </g>
    )}
  </svg>
  );
}
