import { useId, useLayoutEffect } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { LaunchPlan } from "../application/project-contract";
import { useListbox } from "./useListbox";

interface ScriptSelectProps {
  plans: LaunchPlan[];
  value: string;
  disabled: boolean;
  open: boolean;
  keyboard: boolean;
  onChange: (id: string) => void;
  onOpenChange: (open: boolean, keyboard: boolean) => void;
}

export function ScriptSelect({ plans, value, disabled, open, keyboard, onChange, onOpenChange }: ScriptSelectProps) {
  const id = useId();
  const selectedIndex = plans.findIndex(plan => plan.id === value);
  const selected = plans[selectedIndex];
  const unavailable = disabled || !selected;
  const expanded = open && !unavailable;

  function choose(planId: string, fromKeyboard: boolean) {
    onChange(planId); onOpenChange(false, fromKeyboard);
    listbox.trigger.current?.focus({ preventScroll: true });
  }

  const listbox = useListbox({
    count: plans.length, selected: selectedIndex, open: expanded, disabled: unavailable, onOpenChange,
    texts: index => [plans[index].commandDisplay, plans[index].scriptName], onChoose: index => choose(plans[index].id, true),
  });

  useLayoutEffect(() => {
    if (open && unavailable) onOpenChange(false, true);
  }, [open, unavailable, onOpenChange]);

  return <div ref={listbox.root} className="script-control" data-keyboard={keyboard}
    onBlur={event => { if (expanded && !event.currentTarget.contains(event.relatedTarget)) onOpenChange(false, keyboard); }}>
    <div id={`${id}-label`} className="script-select-caption">Application and script</div>
    <button {...listbox.triggerProps} ref={listbox.trigger} aria-labelledby={`${id}-label ${id}-value`}>
      <code id={`${id}-value`}>{selected?.commandDisplay ?? "No command available"}</code><ChevronDown size={15} aria-hidden="true" />
    </button>
    {expanded && <div className="script-select-popup">
      <div ref={listbox.list} className="script-select-options" id={listbox.listId} role="listbox" aria-labelledby={`${id}-label`}>
        {plans.map((plan, index) => <div {...listbox.optionProps(index)} key={plan.id} className="script-select-option"
          aria-selected={plan.id === value} aria-label={`${plan.commandDisplay} (${plan.appRoot})`} title={plan.appRoot} onClick={event => choose(plan.id, event.detail === 0)}>
          <code>{plan.commandDisplay}</code>{plan.id === value && <Check size={15} aria-hidden="true" />}
        </div>)}
      </div>
    </div>}
  </div>;
}
