/**
 * Text drawn with square dots. Accents are dropped and letters the grid does not
 * have (other alphabets) fall back to normal type, so any keyword can be shown.
 */

const GLYPHS: Record<string, string> = {
  A: "01110 10001 10001 11111 10001 10001 10001",
  B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01111 10000 10000 10000 10000 10000 01111",
  D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111",
  F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01111 10000 10000 10011 10001 10001 01111",
  H: "10001 10001 10001 11111 10001 10001 10001",
  I: "111 010 010 010 010 010 111",
  J: "00111 00010 00010 00010 00010 10010 01100",
  K: "10001 10010 10100 11000 10100 10010 10001",
  L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001",
  N: "10001 11001 10101 10011 10001 10001 10001",
  O: "01110 10001 10001 10001 10001 10001 01110",
  P: "11110 10001 10001 11110 10000 10000 10000",
  Q: "01110 10001 10001 10001 10101 10010 01101",
  R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110",
  T: "11111 00100 00100 00100 00100 00100 00100",
  U: "10001 10001 10001 10001 10001 10001 01110",
  V: "10001 10001 10001 10001 01010 01010 00100",
  W: "10001 10001 10001 10101 10101 11011 10001",
  X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100",
  Z: "11111 00001 00010 00100 01000 10000 11111",
  "0": "01110 10001 10011 10101 11001 10001 01110",
  "1": "010 110 010 010 010 010 111",
  "2": "01110 10001 00001 00110 01000 10000 11111",
  "3": "11110 00001 00001 01110 00001 00001 11110",
  "4": "10010 10010 10010 11111 00010 00010 00010",
  "5": "11111 10000 11110 00001 00001 10001 01110",
  "6": "01110 10000 10000 11110 10001 10001 01110",
  "7": "11111 00001 00010 00100 01000 01000 01000",
  "8": "01110 10001 10001 01110 10001 10001 01110",
  "9": "01110 10001 10001 01111 00001 00001 01110",
  " ": "00 00 00 00 00 00 00",
  "-": "000 000 000 111 000 000 000",
  "!": "1 1 1 1 1 0 1",
  "?": "01110 10001 00001 00110 00100 00000 00100",
};

const GAP = 0.2;

interface PixelTextProps {
  text: string;
  /** Height of the letters, in pixels. */
  height?: number;
  className?: string;
}

export default function PixelText({
  text,
  height = 42,
  className = "",
}: PixelTextProps) {
  const letters = [
    ...text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase(),
  ];

  if (letters.length === 0 || letters.some((letter) => !GLYPHS[letter])) {
    return (
      <span
        className={`block truncate font-light ${className}`}
        style={{ fontSize: height * 0.8, lineHeight: `${height}px` }}
      >
        {text}
      </span>
    );
  }

  const columns: string[] = [];
  let x = 0;
  for (const letter of letters) {
    const rows = GLYPHS[letter].split(" ");
    rows.forEach((row, y) => {
      [...row].forEach((dot, column) => {
        if (dot === "1") {
          const size = 1 - GAP;
          columns.push(
            `M${(x + column + GAP / 2).toFixed(1)} ${(y + GAP / 2).toFixed(1)}h${size}v${size}h-${size}z`
          );
        }
      });
    });
    x += rows[0].length + 1;
  }

  return (
    <svg
      role="img"
      aria-label={text}
      viewBox={`0 0 ${x - 1} 7`}
      preserveAspectRatio="xMinYMid meet"
      fill="currentColor"
      className={`block max-w-full ${className}`}
      style={{ height, width: ((x - 1) / 7) * height }}
    >
      <path d={columns.join("")} />
    </svg>
  );
}
