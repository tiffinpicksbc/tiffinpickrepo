"use client";

import { useState, type ComponentProps } from "react";
import { formatPhoneTyping } from "@/lib/phone-format";
import { Input } from "./field";

type Props = Omit<ComponentProps<typeof Input>, "type" | "value" | "onChange" | "defaultValue"> & {
  defaultValue?: string;
};

/** A 10-digit Canadian phone number, formatted as it is typed and never longer than one. */
export function PhoneInput({ defaultValue = "", ...props }: Props) {
  const [value, setValue] = useState(() => formatPhoneTyping(defaultValue));
  return (
    <Input
      {...props}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      placeholder="604-555-0123"
      value={value}
      onChange={(e) => setValue(formatPhoneTyping(e.target.value))}
    />
  );
}
