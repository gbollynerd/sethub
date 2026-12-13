"use client";

export interface Option {
  id: string;
  name: string;
}

export interface JoinOptions {
  /** Universities and polytechnics have courses; secondary schools have classes. */
  uses_course?: boolean;
  department_required: boolean;
  departments: Option[];
  houses: Option[];
  hostels: Option[];
}

export interface JoinChoices {
  department_id: string;
  house_id: string;
  hostel_id: string;
}

export const EMPTY_CHOICES: JoinChoices = { department_id: "", house_id: "", hostel_id: "" };

/** Problem with the choices, if any. Department may be required by the set. */
export function choicesProblem(options: JoinOptions | null, choices: JoinChoices): string | null {
  if (options?.department_required && options.departments.length && !choices.department_id) {
    return "Choose your department.";
  }
  return null;
}

/**
 * Department, house and hostel pickers for someone joining a set. Each one
 * only appears when the set or school has that list set up.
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
  const fields: Array<{ key: keyof JoinChoices; label: string; list: Option[]; required: boolean; hint?: string }> = [
    {
      key: "department_id",
      label: "Department",
      list: options.departments,
      required: options.department_required,
      hint: "You'll be added to this department and its channels.",
    },
    { key: "house_id", label: "House", list: options.houses, required: false },
    { key: "hostel_id", label: "Hostel", list: options.hostels, required: false },
  ];
  const shown = fields.filter((f) => f.list.length);
  if (!shown.length) return null;

  return (
    <>
      {shown.map((f) => (
        <div key={f.key} className={`min-w-0 ${f.key === "department_id" ? "sm:col-span-2" : ""}`}>
          <label className="field-label" htmlFor={`${idPrefix}-${f.key}`}>
            {f.label}
            {f.required ? " *" : ""}
          </label>
          <select
            id={`${idPrefix}-${f.key}`}
            className="field"
            value={value[f.key]}
            onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
            required={f.required}
          >
            <option value="">{`Choose your ${f.label.toLowerCase()}${f.required ? "" : " (optional)"}`}</option>
            {f.list.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
          {f.hint ? <p className="mt-1.5 text-xs text-[var(--color-subtle)]">{f.hint}</p> : null}
        </div>
      ))}
    </>
  );
}
