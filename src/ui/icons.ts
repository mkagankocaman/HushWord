import {
  createElement,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  CircleHelp,
  Clock,
  Flag,
  Home,
  Layers,
  ListChecks,
  Mic,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scale,
  Shuffle,
  SkipForward,
  Trash2,
  Trophy,
  Undo2,
  UserPlus,
  Users,
  Vibrate,
  VibrateOff,
  Volume2,
  VolumeX,
  X,
  XCircle,
  type IconNode,
} from 'lucide';

const ICONS = {
  arrowLeft: ArrowLeft,
  arrowRight: ArrowRight,
  arrowUpDown: ArrowUpDown,
  check: Check,
  chevronDown: ChevronDown,
  helpCircle: CircleHelp,
  clock: Clock,
  flag: Flag,
  home: Home,
  layers: Layers,
  listChecks: ListChecks,
  mic: Mic,
  minus: Minus,
  pause: Pause,
  play: Play,
  plus: Plus,
  rotateCcw: RotateCcw,
  scale: Scale,
  shuffle: Shuffle,
  skipForward: SkipForward,
  trash2: Trash2,
  trophy: Trophy,
  undo2: Undo2,
  userPlus: UserPlus,
  users: Users,
  vibrate: Vibrate,
  vibrateOff: VibrateOff,
  volume2: Volume2,
  volumeX: VolumeX,
  x: X,
  xCircle: XCircle,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof ICONS;

/**
 * Creates a tree-shaken Lucide SVG element with clean accessibility defaults.
 */
export function createIcon(
  name: IconName,
  attrs: Record<string, string | number> = {},
): SVGElement {
  const iconNode = ICONS[name];
  return createElement(iconNode, {
    'aria-hidden': 'true',
    'stroke-width': 2.2,
    ...attrs,
  });
}

/**
 * Replaces the contents of a container element with a single Lucide icon.
 */
export function mountIcon(
  container: HTMLElement | null,
  name: IconName,
  attrs?: Record<string, string | number>,
): void {
  if (!container) return;
  container.textContent = '';
  container.appendChild(createIcon(name, attrs));
}

/**
 * Hydrates all `[data-icon]` placeholders inside the given root node.
 */
export function hydrateIcons(root: ParentNode = document): void {
  const nodes = root.querySelectorAll<HTMLElement>('[data-icon]');
  nodes.forEach((el) => {
    const iconKey = el.dataset.icon;
    if (iconKey && iconKey in ICONS) {
      mountIcon(el, iconKey as IconName);
    }
  });
}
