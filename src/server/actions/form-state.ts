export type FormState = {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: Record<string, string>;
  /** Raw submitted values, echoed back so the form keeps them after an error. */
  values?: Record<string, string | string[]>;
};

export const initialFormState: FormState = { status: "idle" };

/** Name of the hidden honeypot input. Real people never fill it in. */
export const HONEYPOT_FIELD = "website";
