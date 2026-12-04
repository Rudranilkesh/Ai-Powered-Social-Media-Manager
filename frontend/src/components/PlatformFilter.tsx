import { CheckIcon, ChevronDownIcon, ListFilterIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { PLATFORMS } from "../assets/assets";

const options = [{ id: "", name: "All platforms", icon: ListFilterIcon }, ...PLATFORMS];

export default function PlatformFilter({ value, onChange }: { value: string; onChange: (id: string) => void }) {
    const id = useId();
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const list = useRef<HTMLUListElement>(null);
    const selected = options.find(option => option.id === value) ?? options[0];

    useEffect(() => {
        if (!open) return;
        list.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
        const closeOnOutsideClick = (event: PointerEvent) => {
            if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener("pointerdown", closeOnOutsideClick);
        return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
    }, [open]);

    const close = () => {
        setOpen(false);
        trigger.current?.focus();
    };

    const moveFocus = (event: KeyboardEvent<HTMLUListElement>) => {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
            return;
        }
        const buttons = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? []);
        const current = buttons.findIndex(button => button === event.target);
        let next: number;
        switch (event.key) {
            case "ArrowDown": next = Math.min(current + 1, buttons.length - 1); break;
            case "ArrowUp": next = Math.max(current - 1, 0); break;
            case "Home": next = 0; break;
            case "End": next = buttons.length - 1; break;
            default: return;
        }
        event.preventDefault();
        buttons[next]?.focus();
    };

    return <div ref={root} className="relative" onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
        <span id={`${id}-label`} className="sr-only">Filter by platform</span>
        <button ref={trigger} type="button" aria-labelledby={`${id}-label ${id}-value`}
            aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined}
            onClick={() => setOpen(current => !current)} onKeyDown={event => {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    setOpen(true);
                }
            }}
            className={`flex min-h-11 w-full items-center gap-3 rounded-xl border px-3 text-left text-sm font-medium text-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none ${open ? "border-brand/60 bg-surface-soft" : "border-line bg-surface hover:border-brand/40 hover:bg-canvas"}`}>
            <selected.icon aria-hidden="true" className="size-4 shrink-0 text-brand" />
            <span id={`${id}-value`} className="min-w-0 flex-1 truncate">{selected.name}</span>
            <ChevronDownIcon aria-hidden="true" className={`size-4 shrink-0 text-ink-muted ${open ? "rotate-180" : ""}`} />
        </button>
        {open && <ul id={id} ref={list} role="listbox" aria-labelledby={`${id}-label`} onKeyDown={moveFocus}
            className="absolute inset-x-0 top-full z-20 mt-2 max-h-64 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-lg shadow-ink/10">
            {options.map(option => {
                const active = option.id === selected.id;
                return <li key={option.id} role="presentation">
                    <button type="button" role="option" aria-selected={active} tabIndex={-1} onClick={() => {
                        onChange(option.id);
                        close();
                    }}
                        className={`flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm focus-visible:bg-canvas focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-brand ${active ? "bg-surface-soft font-semibold text-brand" : "text-ink hover:bg-canvas"}`}>
                        <option.icon aria-hidden="true" className="size-4 shrink-0" />
                        <span className="min-w-0 flex-1">{option.name}</span>
                        {active && <CheckIcon aria-hidden="true" className="size-4 shrink-0" />}
                    </button>
                </li>;
            })}
        </ul>}
    </div>;
}
