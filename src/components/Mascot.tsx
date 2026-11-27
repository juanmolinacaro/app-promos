// Personaje provisional del vendedor virtual. Se reemplaza cuando se defina el diseño final.
export function Mascot({ talking, size = 96 }: { talking: boolean; size?: number }) {
  return (
    <svg
      className="mascot"
      width={size}
      height={size * 1.1}
      viewBox="0 0 100 110"
      role="img"
      aria-label="Vendedor virtual: figura naranja redonda y sonriente con un pin de ubicación en la cabeza"
    >
      <line x1="50" y1="24" x2="50" y2="12" stroke="#ffd2b5" strokeWidth="3" strokeLinecap="round" />
      <path d="M50 0c-6 0-10 4.5-10 10 0 7 10 15 10 15s10-8 10-15c0-5.5-4-10-10-10z" fill="#ffffff" />
      <circle cx="50" cy="10" r="3.5" fill="#f26a1b" />
      <ellipse cx="50" cy="68" rx="40" ry="38" fill="#f26a1b" />
      <ellipse cx="50" cy="80" rx="26" ry="18" fill="#ff8a42" />
      <ellipse cx="36" cy="60" rx="5.5" ry="7.5" fill="#14202b" />
      <ellipse cx="64" cy="60" rx="5.5" ry="7.5" fill="#14202b" />
      <circle cx="38" cy="57" r="1.8" fill="#ffffff" />
      <circle cx="66" cy="57" r="1.8" fill="#ffffff" />
      <circle cx="26" cy="72" r="5" fill="#ffb38a" />
      <circle cx="74" cy="72" r="5" fill="#ffb38a" />
      {talking ? (
        <ellipse className="mouth-talk" cx="50" cy="79" rx="8" ry="6.5" fill="#14202b" />
      ) : (
        <path d="M40 76 Q50 85 60 76" fill="none" stroke="#14202b" strokeWidth="3.5" strokeLinecap="round" />
      )}
    </svg>
  );
}
