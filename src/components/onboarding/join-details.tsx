"use client";

import { NOT_APPLICABLE } from "@/lib/profile-na";
import { PhotoStep } from "@/components/onboarding/photo-step";

export interface Option {
  id: string;
  name: string;
}

export interface JoinOptions {
  /** Universities and polytechnics have courses; secondary schools have classes. */
  uses_course?: boolean;
  department_required: boolean;
  departments: Option[];
  classes?: Option[];
  houses: Option[];
  hostels: Option[];
}

export interface JoinChoices {
  department_id: string;
  class_arm: string;
  house_id: string;
  hostel_id: string;
}

export const EMPTY_CHOICES: JoinChoices = { department_id: "", class_arm: "", house_id: "", hostel_id: "" };

/**
 * Problem with the choices, if any. Whatever the set or school has set up is
 * asked for, so organisers know who everyone is; each question has a way out.
 */
export function choicesProblem(options: JoinOptions | null, choices: JoinChoices): string | null {
  if (!options) return null;
  if (options.departments.length && !choices.department_id) return "Choose your department.";
  if (!options.uses_course && !choices.class_arm.trim()) {
    return options.classes?.length ? "Choose the class you finished in." : "Enter the class you finished in.";
  }
  if (options.houses.length && !choices.house_id) return "Choose your house.";
  if (options.hostels.length && !choices.hostel_id) return "Choose your hostel.";
  return null;
}

/** The chosen department, or null when it isn't listed. */
export const chosenDepartment = (c: JoinChoices) => (c.department_id === NOT_APPLICABLE ? null : c.department_id || null);

/** The choices as the join functions expect them. */
export function choicesProfile(choices: JoinChoices) {
  const value = (v: string) => (v === NOT_APPLICABLE ? null : v.trim() || null);
  return {
    class_arm: value(choices.class_arm),
    house_id: value(choices.house_id),
    hostel_id: value(choices.hostel_id),
    not_applicable: [
      choices.class_arm === NOT_APPLICABLE ? "class" : null,
      choices.house_id === NOT_APPLICABLE ? "house" : null,
      choices.hostel_id === NOT_APPLICABLE ? "hostel" : null,
    ].filter(Boolean),
  };
}

/**
 * Photo, department, class, house and hostel for someone joining a set. Each
 * list only appears when the set or school has it set up.
 */
export function JoinDetails({
  options,
  value,
  onChange,
  idPrefix,
}: {
  options: JoinOptions | null;
  value: JoinChoices;
  onChange: (next: JoinChoices) => void;
  idPrefix: string;
}) {
  if (!options) return null;
  const classes = options.classes ?? [];
  const named = (list: Option[]) => list.map((o) => ({ value: o.id, label: o.name }));
  const fields: Array<{ key: keyof JoinChoices; label: string; list: Array<{ value: string; label: string }>; out?: string; hint?: string; wide?: boolean }> = [
    {
      key: "department_id",
      label: "Department",
      list: named(options.departments),
      hint: "You'll be added to this department and its channels.",
      wide: true,
      out: options.department_required ? undefined : "Mine isn't listed",
    },
    // Classes are stored by name, so what members typed before the list existed still counts.
    { key: "class_arm", label: "Class", list: options.uses_course ? [] : classes.map((c) => ({ value: c.name, label: c.name })), out: "I don't remember", hint: "The class you finished in." },
    { key: "house_id", label: "House", list: named(options.houses), out: "I don't remember, or didn't have one" },
    { key: "hostel_id", label: "Hostel", list: named(options.hostels), out: "I was a day student, or don't remember" },
  ];

  return (
    <>
      <PhotoStep />
      {!options.uses_course && !classes.length ? (
        <div className="min-w-0">
          <label className="field-label" htmlFor={`${idPrefix}-class_arm`}>Class *</label>
          <input
            id={`${idPrefix}-class_arm`}
            className="field"
            value={value.class_arm}
            maxLength={60}
            required
            onChange={(e) => onChange({ ...value, class_arm: e.target.value })}
            placeholder="e.g. SS3 Science A"
          />
          <p className="mt-1.5 text-xs text-[var(--color-subtle)]">The class you finished in.</p>
        </div>
      ) : null}
      {fields.filter((f) => f.list.length).map((f) => (
        <div key={f.key} className={`min-w-0 ${f.wide ? "sm:col-span-2" : ""}`}>
          <label className="field-label" htmlFor={`${idPrefix}-${f.key}`}>{f.label} *</label>
          <select
            id={`${idPrefix}-${f.key}`}
            className="field"
            value={value[f.key]}
            onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
            required
          >
            <option value="">{`Choose your ${f.label.toLowerCase()}`}</option>
            {f.list.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
            {f.out ? <option value={NOT_APPLICABLE}>{f.out}</option> : null}
          </select>
          {f.hint ? <p className="mt-1.5 text-xs text-[var(--color-subtle)]">{f.hint}</p> : null}
        </div>
      ))}
    </>
  );
}
