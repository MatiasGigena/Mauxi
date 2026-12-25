import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";

interface Listbox {
  count: number;
  /** Index of the chosen option, -1 for none. */
  selected: number;
  open: boolean;
  disabled: boolean;
  /** What typing matches an option by. */
  texts: (index: number) => string[];
  onOpenChange: (open: boolean, keyboard: boolean) => void;
  onChoose: (index: number) => void;
  /** Changes when the options are filtered, so the active one is brought back into view. */
  filter?: string;
}

/** A combobox button with a popup list: arrows, Home/End, typeahead, Enter, Escape, Tab and closing on an outside press. */
export function useListbox({ count, selected, open, disabled, texts, onOpenChange, onChoose, filter }: Listbox) {
  const [active, setActive] = useState(0);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** The pointer made the option active: scrolling it into view would move the list under the pointer. */
  const activeFromPointer = useRef(false);
  const typeahead = useRef({ text: "", time: 0 });
  const activeIndex = Math.min(active, Math.max(0, count - 1));
  const activeId = `${id}-option-${activeIndex}`;

  function moveTo(index: number) { activeFromPointer.current = false; setActive(index); }

  function show(keyboard: boolean, index = Math.max(0, selected)) {
    typeahead.current = { text: "", time: 0 };
    moveTo(index); onOpenChange(true, keyboard);
  }

  useEffect(() => {
    if (!open) return;

    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target instanceof Node ? event.target : null)) onOpenChange(false, false);
    };

    document.addEventListener("pointerdown", outside);

    return () => document.removeEventListener("pointerdown", outside);
  }, [open, onOpenChange]);
  useLayoutEffect(() => {
    const option = document.getElementById(activeId);

    if (!open || activeFromPointer.current || !option || !list.current) return;
    const item = option.getBoundingClientRect(); const bounds = list.current.getBoundingClientRect();

    if (item.top < bounds.top) list.current.scrollTop -= bounds.top - item.top;
    else if (item.bottom > bounds.bottom) list.current.scrollTop += item.bottom - bounds.bottom;
  }, [open, activeId, filter]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.key === "Tab") { if (open) onOpenChange(false, true);

    return; }

    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    const edge = event.key === "Home" ? 0 : event.key === "End" ? count - 1 : null;
    const typed = event.key.length === 1 && event.key !== " ";

    if (!step && edge === null && !typed && !(open && ["Escape", "Enter", " "].includes(event.key))) return;
    event.preventDefault(); event.stopPropagation();

    if (event.key === "Escape") onOpenChange(false, true);
    else if (step) {
      if (!open) show(true);
      else if (count) moveTo((activeIndex + step + count) % count);
    } else if (edge !== null) {
      if (open) moveTo(edge); else show(true, edge);
    } else if (typed) {
      const now = Date.now();
      const text = (now - typeahead.current.time < 700 ? typeahead.current.text : "") + event.key.toLowerCase();
      const prefix = [...text].every(char => char === text[0]) ? text[0] : text;
      const start = open ? activeIndex : selected;
      const candidates = Array.from({ length: count }, (_, offset) => (start + offset + 1) % count);
      const index = candidates.find(index => texts(index).some(text => text.toLowerCase().startsWith(prefix)));

      if (!open) show(true, index); else if (index !== undefined) moveTo(index);
      typeahead.current = { text, time: now };
    } else if (count) onChoose(activeIndex);
  }

  return {
    root, trigger, list, listId: `${id}-list`, moveTo,
    triggerProps: {
      type: "button", role: "combobox", className: "script-select-trigger", disabled, onKeyDown,
      "aria-haspopup": "listbox", "aria-expanded": open, "aria-controls": open ? `${id}-list` : undefined, "aria-activedescendant": open && count ? activeId : undefined,
      onClick: (event: MouseEvent) => open ? onOpenChange(false, event.detail === 0) : show(event.detail === 0),
    } as const,
    optionProps: (index: number) => ({
      role: "option", id: `${id}-option-${index}`, "data-active": index === activeIndex,
      onPointerMove: (event: ReactPointerEvent) => { if (event.pointerType === "mouse") { activeFromPointer.current = true; setActive(index); } },
      onMouseDown: (event: MouseEvent) => event.preventDefault(),
    }) as const,
  };
}
