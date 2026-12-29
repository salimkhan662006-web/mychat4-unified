// KashirAX: the lacquered papier-mâché box of a workforce, drawn flat. The colours come from the workforce's id,
// so a workforce always has the same box.
const LACQUERS = [
  { ground: "#17110f", flower: "#e0476a" },
  { ground: "#8f1f33", flower: "#f0b23c" },
  { ground: "#1b4d6b", flower: "#f08a5d" },
  { ground: "#1c5a44", flower: "#e0476a" },
  { ground: "#4a2560", flower: "#f0b23c" },
];

function Flower({ x, y, size, petal, heart }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      {[0, 1, 2, 3, 4].map((k) => (
        <circle key={k} cx={4 * Math.cos(k * 1.2566)} cy={4 * Math.sin(k * 1.2566)} r="2.9" fill={petal} />
      ))}
      <circle r="2.2" fill={heart} />
    </g>
  );
}

export default function PapierBox({ id, width = 104 }) {
  let sum = 0;
  for (const c of String(id || "")) sum = (sum * 31 + c.charCodeAt(0)) >>> 0;
  const { ground, flower } = LACQUERS[sum % LACQUERS.length];
  const vine = (y) => `M14 ${y}C26 ${y - 6} 34 ${y + 6} 46 ${y}S66 ${y - 6} 78 ${y}S94 ${y + 5} 98 ${y}`;
  const white = { petal: "#f6efe0", heart: "#c79a3a" };
  const bright = { petal: flower, heart: "#f6d36b" };
  return (
    <svg className="kx-box" aria-hidden="true" width={width} height={Math.round((width * 78) / 112)} viewBox="0 0 112 78">
      <path d="M8 36H104V62Q104 71 95 71H17Q8 71 8 62Z" fill={ground} />
      <path d="M8 60H104V62Q104 71 95 71H17Q8 71 8 62Z" fill="#c79a3a" />
      <path d="M5 38V25Q5 7 24 7H88Q107 7 107 25V38Z" fill={ground} />
      <path d="M5 32H107V38H5Z" fill="#c79a3a" />
      <path d="M5 38H107" stroke="#1d1512" strokeWidth="1.6" />
      <path d="M14 27Q14 13 27 13H85Q98 13 98 27" fill="none" stroke="#e9c877" strokeWidth="1.3" />
      {[23, 49].map((y) => <path key={y} d={vine(y)} fill="none" stroke="#6fbf7c" strokeWidth="1.6" />)}
      <Flower x={56} y={22} size={1.25} {...bright} />
      <Flower x={32} y={23} size={0.85} {...white} />
      <Flower x={80} y={23} size={0.85} {...white} />
      <Flower x={56} y={49} size={1.15} {...white} />
      <Flower x={30} y={49} size={0.95} {...bright} />
      <Flower x={82} y={49} size={0.95} {...bright} />
    </svg>
  );
}
