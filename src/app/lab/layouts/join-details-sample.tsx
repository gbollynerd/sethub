"use client";

import { useState } from "react";
import { EMPTY_CHOICES, JoinDetails } from "@/components/onboarding/join-details";

const list = (names: string[]) => names.map((name, i) => ({ id: String(i), name }));

/** The joining questions with every list set up. */
export function JoinDetailsSample() {
  const [value, onChange] = useState(EMPTY_CHOICES);
  return (
    <JoinDetails
      idPrefix="lab"
      value={value}
      onChange={onChange}
      options={{ uses_course: false, department_required: false, departments: list(["Computer Science"]), classes: list(["SS3 Science A", "SS3 Gold"]), houses: list(["Red House"]), hostels: list(["Hostel One"]) }}
    />
  );
}
