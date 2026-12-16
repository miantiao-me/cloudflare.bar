import { type Resource } from "./api.ts";
import { store as s, paint } from "./state.ts";

type Node = { type: string; props: Record<string, unknown>; children: Node[] };
type Child = Node | null | undefined | false;
export function n(type: string, props: Record<string, unknown> = {}, ...children: Child[]): Node {
  return { type, props, children: children.filter((c): c is Node => !!c) };
}
export const media =
  typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : undefined;
const motionMedia =
  typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : undefined;
let mediaBound = false;
export function bindMedia() {
  if (mediaBound) return;
  mediaBound = true;
  media?.addEventListener("change", paint);
  if (motionMedia && motionMedia !== media) motionMedia.addEventListener("change", paint);
}
export function unbindMedia() {
  if (!mediaBound) return;
  mediaBound = false;
  media?.removeEventListener?.("change", paint);
  if (motionMedia && motionMedia !== media) motionMedia.removeEventListener?.("change", paint);
}
bindMedia();
export const prefersReducedMotion = () =>
  Boolean(motionMedia && motionMedia !== media && motionMedia.matches);
export let accent = "",
  muted = "",
  bg = "",
  ink = "",
  line = "",
  hover = "";
export function theme() {
  const dark = media?.matches;
  accent = dark ? "#ff974e" : "#b44b06";
  muted = dark ? "#a1a1aa" : "#62626d";
  bg = dark ? "#121214" : "#ffffff";
  ink = dark ? "#ededed" : "#19191d";
  line = dark ? "#2b2b30" : "#e5e5e8";
  hover = dark ? "#ffffff12" : "#11111b0c";
}
export const text = (value: string, fontSize = 13, textColor = ink, fontWeight = 400, props = {}) =>
  n("Text", {
    text: value,
    fontSize,
    textColor,
    fontWeight,
    fontFeatures: "tnum",
    minWidth: 0,
    shrink: 1,
    singleLine: true,
    ...props,
  });
export const label = (v: string) => text(v, 12, muted);
export const note = (v: string) => text(v, 12, muted, 400, { singleLine: false });
export const space = () => n("Spacer");
export const row = (...children: Child[]) =>
  n("Row", { gap: 8, alignItems: "center", fillWidth: true }, ...children);
export const column = (gap: number, ...children: Child[]) =>
  n("Column", { gap, fillWidth: true, shrink: 0 }, ...children);
export const divider = () => n("Box", { background: line, height: 1, fillWidth: true, shrink: 0 });
export const icon = (name: string, color = muted, size = 16) =>
  n("Icon", { name, fontSize: size, width: size, height: size, textColor: color, shrink: 0 });
export const mark = "simple-icons:cloudflare";
export function button(
  key: string,
  title: string,
  click: () => void,
  content: Node,
  props: Record<string, unknown> = {},
) {
  const disabled = Boolean(props.disabled);
  const rest = { ...props };
  if (disabled) {
    delete rest.hover;
    delete rest.pressed;
  }
  return n(
    "ButtonBase",
    {
      key,
      label: title,
      center: true,
      height: 30,
      radius: 6,
      cursor: disabled ? "default" : "pointer",
      focusRingColor: accent,
      ...(disabled
        ? { disabled: true, disabledStyle: { opacity: 0.45 } }
        : {
            onClick: click,
            hover: { background: hover },
            pressed: { background: line },
          }),
      ...rest,
    },
    content,
  );
}
export const action = (
  key: string,
  title: string,
  name: string,
  fn: () => void,
  active = false,
  options: { disabled?: boolean; spin?: boolean } = {},
) => {
  const spin = Boolean(options.spin) && !prefersReducedMotion();
  return button(
    key,
    title,
    fn,
    n("Icon", {
      name: "ri:" + name,
      fontSize: 16,
      width: 16,
      height: 16,
      textColor: active ? accent : muted,
      shrink: 0,
      ...(spin
        ? {
            keyframes: {
              duration: 900,
              repeat: -1,
              ease: "linear",
              frames: [
                { at: 0, rotate: 0 },
                { at: 1, rotate: 360 },
              ],
            },
          }
        : {}),
    }),
    {
      width: 30,
      tooltip: title,
      ...(options.disabled ? { disabled: true } : {}),
    },
  );
};
export function command(
  key: string,
  title: string,
  click: () => void,
  kind: "primary" | "secondary" | "danger" | "cancel" | "confirm" = "secondary",
  disabled = false,
) {
  const dark = media?.matches;
  const red = dark ? "#ff9189" : "#b42318";
  const solid = kind === "primary" || kind === "confirm";
  const color = solid ? bg : kind === "danger" ? red : ink;
  return button(key, title, click, text(title, 13, color, 550), {
    height: kind === "primary" ? 36 : 32,
    padding: [0, 14],
    ...(kind === "cancel" || kind === "confirm" ? { grow: 1 } : { fillWidth: true }),
    background: solid
      ? kind === "confirm"
        ? red
        : accent
      : kind === "danger"
        ? red + "12"
        : hover,
    focusRingColor: kind === "confirm" || kind === "danger" ? red : accent,
    hover: solid ? { opacity: 0.88 } : { background: kind === "danger" ? red + "24" : line },
    pressed: { opacity: 0.72 },
    disabled,
    disabledStyle: { opacity: 0.5 },
    cursor: disabled ? "default" : "pointer",
    autoFocus: kind === "cancel",
  });
}
export function select(
  key: string,
  items: Resource[],
  value: string,
  onChange: (id: string) => void,
) {
  const current = items.find((item) => item.id === value)?.name || value || "—";
  const compact = key === "metric" || key === "account";
  const width = key === "metric" ? 136 : key === "account" ? 128 : undefined;
  const trigger = {
    ...(width ? { width } : { fillWidth: true }),
    minWidth: 0,
    height: compact ? 28 : 32,
    padding: [0, 9],
    gap: 6,
    tw: "flex-row items-center cursor-pointer rounded-md",
    background: key === "account" ? "#00000000" : hover,
    focusRingColor: accent,
    hover: { background: line },
    pressed: { background: accent + "20" },
  };
  const content = [
    text(current, compact ? 12 : 13, ink, 500, { grow: 1, tooltipTruncated: true }),
    icon("ri:arrow-down-s-line", muted, 15),
  ];
  const popup = {
    padding: 4,
    margin: [3, 0],
    radius: 8,
    background: bg,
    border: [1, line],
    width: compact ? (key === "account" ? 216 : 160) : 368,
    tw: "shadow-md",
  };
  const option = ({ id, name }: Resource) => [
    text(name, 12, id === value ? accent : ink, id === value ? 600 : 450, {
      grow: 1,
      tooltipTruncated: true,
    }),
    id === value ? icon("ri:check-line", accent, 14) : n("Box", { width: 14, shrink: 0 }),
  ];
  const itemStyle = {
    height: 30,
    padding: [0, 8],
    gap: 8,
    radius: 5,
    fillWidth: true,
    shrink: 0,
    tw: "flex-row items-center cursor-pointer",
    focusRingColor: accent,
    focusRingOffset: -2,
    hover: { background: hover },
    pressed: { background: line },
  };
  // SelectBase requires direct Part descendants. Longer menus need a scrollable viewport.
  if (items.length > 7) {
    const menu = "picker-" + key;
    const open = s.expanded === menu;
    const toggle = () => {
      s.expanded = open ? "" : menu;
      paint();
    };
    return n(
      "Column",
      width ? { width } : { fillWidth: true },
      n(
        "ButtonBase",
        { ...trigger, key, label: current, expanded: open, onClick: toggle },
        ...content,
      ),
      open &&
        n(
          "PopoverBase",
          { key: menu, open: true, anchor: key, onDismiss: toggle },
          n(
            "Part",
            { name: "panel", ...popup },
            n(
              "Scroll",
              { height: 210, fillWidth: true },
              n(
                "Column",
                { fillWidth: true, focusGroup: "vertical" },
                ...items.map((item) =>
                  n(
                    "ButtonBase",
                    {
                      ...itemStyle,
                      key: "option-" + item.id,
                      label: item.name,
                      autoFocus: item.id === value,
                      focusVisible: { background: hover },
                      onClick: () => {
                        s.expanded = "";
                        onChange(item.id);
                        paint();
                      },
                    },
                    ...option(item),
                  ),
                ),
              ),
            ),
          ),
        ),
    );
  }
  return n(
    "SelectBase",
    { key, value, label: current, onChange },
    n("Part", { name: "trigger", ...trigger }, ...content),
    n(
      "Part",
      { name: "popup", ...popup },
      ...items.map((item) =>
        n(
          "Part",
          {
            ...itemStyle,
            name: "item",
            key: "option-" + item.id,
            label: item.name,
            value: item.id,
            highlighted: { background: hover },
          },
          ...option(item),
        ),
      ),
    ),
  );
}
