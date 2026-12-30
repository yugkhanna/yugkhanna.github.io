type Three = readonly [string, string, string];

export interface Theme {
  id: string;
  background: string;
  ink: string;
  muted: string;
  line: string;
  surface: string;
  /** The lit top of a plate, and its shaded sides. */
  plateTop: string;
  plateShade: string;
  /** One colour per topic, in the order of TOPICS: at full glow, and just warming up. */
  hot: Three;
  warm: Three;
}

/** The first theme is the one new visitors see. index.css repeats it for the first paint. */
export const themes = [
  {
    id: "Harbour",
    background: "#CFE0EE",
    ink: "#12263F",
    muted: "#41566F",
    line: "#8FA8BF",
    surface: "#FFFFFF",
    plateTop: "#FCFEFF",
    plateShade: "#7C95B0",
    hot: ["#FF5A1F", "#2C55E8", "#079183"],
    warm: ["#FFC85A", "#9FBEFF", "#8CE6D2"],
  },
  {
    id: "Orchard",
    background: "#DCE8C9",
    ink: "#20331F",
    muted: "#4C6146",
    line: "#9DB287",
    surface: "#FFFFFF",
    plateTop: "#FFFFF6",
    plateShade: "#8AA277",
    hot: ["#E23D2E", "#7A3FC0", "#0D7C4F"],
    warm: ["#FFB84D", "#D3B4FF", "#A5E07A"],
  },
  {
    id: "Sorbet",
    background: "#FAD5CC",
    ink: "#43163A",
    muted: "#7A4263",
    line: "#D29A9C",
    surface: "#FFFAF6",
    plateTop: "#FFFAF4",
    plateShade: "#CC8D93",
    hot: ["#D6145F", "#5B3FD6", "#D96A00"],
    warm: ["#FF9DAE", "#C5B5FF", "#FFD166"],
  },
  {
    id: "Midnight",
    background: "#181C3B",
    ink: "#F1F0FF",
    muted: "#AEB4DC",
    line: "#4C5490",
    surface: "#262C57",
    plateTop: "#5D67A8",
    plateShade: "#272D5C",
    hot: ["#FF6B4A", "#8C7BFF", "#1FD1A5"],
    warm: ["#FFC46B", "#C9C0FF", "#A8F5DC"],
  },
] as const satisfies readonly [Theme, ...Theme[]];

/** The round button that stands for a theme. */
export const swatch = ({ background, hot }: Theme) =>
  `linear-gradient(135deg, ${background} 50%, ${hot[0]} 50% 67%, ${hot[1]} 67% 84%, ${hot[2]} 84%)`;
