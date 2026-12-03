import Svg, { Circle, Path, Rect } from 'react-native-svg';

type P = { size?: number; color: string; strokeWidth?: number };

const base = (size: number) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none' as const });

export function CameraIcon({ size = 24, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path
        d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.2-1.8A1.5 1.5 0 0 1 10.6 3.5h2.8a1.5 1.5 0 0 1 1.3.7L15.9 6h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-8Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={12.5} r={3.5} stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

export function HomeIcon({ size = 24, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path
        d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1v-8.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ChartIcon({ size = 24, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path d="M5 20V11M12 20V5M19 20v-6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function UserIcon({ size = 24, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Circle cx={12} cy={8.5} r={3.8} stroke={color} strokeWidth={strokeWidth} />
      <Path d="M4.5 20c1.3-3.6 4.2-5.2 7.5-5.2s6.2 1.6 7.5 5.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function ImageIcon({ size = 24, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Rect x={3.5} y={4.5} width={17} height={15} rx={3} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx={9} cy={10} r={1.8} stroke={color} strokeWidth={strokeWidth} />
      <Path d="m4 17 4.5-4.5 3.5 3.5 2.5-2.5L20 18.5" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </Svg>
  );
}

export function BarcodeIcon({ size = 24, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path
        d="M4 7V5.5A1.5 1.5 0 0 1 5.5 4H7M17 4h1.5A1.5 1.5 0 0 1 20 5.5V7M20 17v1.5a1.5 1.5 0 0 1-1.5 1.5H17M7 20H5.5A1.5 1.5 0 0 1 4 18.5V17M8 8v8M11 8v8M14 8v8M17 8v8"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PlusIcon({ size = 24, color, strokeWidth = 2.2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function MinusIcon({ size = 24, color, strokeWidth = 2.2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path d="M5 12h14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function CloseIcon({ size = 24, color, strokeWidth = 2.2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path d="M6 6l12 12M18 6 6 18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function CheckIcon({ size = 24, color, strokeWidth = 2.4 }: P) {
  return (
    <Svg {...base(size)}>
      <Path d="m5 12.5 4.5 4.5L19 7.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function FlameIcon({ size = 24, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path
        d="M12 21c3.9 0 6.5-2.6 6.5-6.3 0-3.4-2.3-5.6-3.6-7.4-.4 1.7-1.4 2.9-2.6 3.4.2-3.2-1.3-5.9-3.8-7.7.1 3-1.7 5.1-3.2 6.9-1 1.3-1.8 2.8-1.8 4.8C5.5 18.4 8.1 21 12 21Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function SparkIcon({ size = 24, color }: P) {
  return (
    <Svg {...base(size)}>
      <Path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7Z" fill={color} />
    </Svg>
  );
}

export function ChevronRight({ size = 20, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path d="m9 6 6 6-6 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function TrashIcon({ size = 20, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path
        d="M5 7h14M10 4h4M7 7l.8 11.2A2 2 0 0 0 9.8 20h4.4a2 2 0 0 0 2-1.8L17 7"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function DropIcon({ size = 24, color, strokeWidth = 2, filled = false }: P & { filled?: boolean }) {
  return (
    <Svg {...base(size)}>
      <Path
        d="M12 3.5c-2.9 3.6-6 7.2-6 10.6A6 6 0 0 0 12 20a6 6 0 0 0 6-5.9c0-3.4-3.1-7-6-10.6Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        fill={filled ? color : 'none'}
      />
    </Svg>
  );
}

export function DumbbellIcon({ size = 24, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path
        d="M8 12h8M5.5 8v8M8 6.5v11M18.5 8v8M16 6.5v11M3 10.5v3M21 10.5v3"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function ClockIcon({ size = 24, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Circle cx={12} cy={12} r={8} stroke={color} strokeWidth={strokeWidth} />
      <Path d="M12 7.5V12l3 2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function HeartIcon({ size = 24, color, strokeWidth = 2, filled = false }: P & { filled?: boolean }) {
  return (
    <Svg {...base(size)}>
      <Path
        d="M12 20s-7.5-4.4-7.5-10.1A4.2 4.2 0 0 1 8.7 5.6c1.4 0 2.6.7 3.3 1.8.7-1.1 1.9-1.8 3.3-1.8a4.2 4.2 0 0 1 4.2 4.3C19.5 15.6 12 20 12 20Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        fill={filled ? color : 'none'}
      />
    </Svg>
  );
}

export function WatchIcon({ size = 24, color, strokeWidth = 2 }: P) {
  return (
    <Svg {...base(size)}>
      <Path
        d="M9 6.5 9.6 3h4.8l.6 3.5M9 17.5l.6 3.5h4.8l.6-3.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M8.5 6.5h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z" stroke={color} strokeWidth={strokeWidth} />
      <Path d="M12 9.5V12l1.5 1" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
