// Vitri: el vendedor virtual. Personaje naranja con un pin de ubicación; mueve la boca cuando habla.
import { useEffect, useState } from "react";
import Svg, { Circle, Ellipse, Line, Path } from "react-native-svg";

export function Mascot({ size = 96, talking = false }: { size?: number; talking?: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!talking) return setOpen(false);
    const t = setInterval(() => setOpen((o) => !o), 180);
    return () => clearInterval(t);
  }, [talking]);

  return (
    <Svg width={size} height={size * 1.1} viewBox="0 0 100 110" accessibilityLabel="Vitri, el vendedor virtual">
      <Line x1="50" y1="24" x2="50" y2="12" stroke="#FFD2B5" strokeWidth="3" strokeLinecap="round" />
      <Path d="M50 0c-6 0-10 4.5-10 10 0 7 10 15 10 15s10-8 10-15c0-5.5-4-10-10-10z" fill="#FDFDFC" />
      <Circle cx="50" cy="10" r="3.5" fill="#F26A1B" />
      <Ellipse cx="50" cy="68" rx="40" ry="38" fill="#F26A1B" />
      <Ellipse cx="50" cy="80" rx="26" ry="18" fill="#FF8A42" />
      <Ellipse cx="36" cy="60" rx="5.5" ry="7.5" fill="#1E2A38" />
      <Ellipse cx="64" cy="60" rx="5.5" ry="7.5" fill="#1E2A38" />
      <Circle cx="38" cy="57" r="1.8" fill="#FDFDFC" />
      <Circle cx="66" cy="57" r="1.8" fill="#FDFDFC" />
      <Circle cx="26" cy="72" r="5" fill="#FFB38A" />
      <Circle cx="74" cy="72" r="5" fill="#FFB38A" />
      {open ? (
        <Ellipse cx="50" cy="80" rx="8" ry="6" fill="#1E2A38" />
      ) : (
        <Path d="M40 76 Q50 85 60 76" fill="none" stroke="#1E2A38" strokeWidth="3.5" strokeLinecap="round" />
      )}
    </Svg>
  );
}
