"use client";

import { useActionState } from "react";
import { Button } from "@/plugins/ui/Button";
import formStyles from "@/plugins/auth/form.module.css";
import { addMonitor, runChecks, type FormState } from "./actions";

export function AddMonitorForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addMonitor, {});
  return (
    <form action={action} className={formStyles.form} key={state.success}>
      <div className={formStyles.row}>
        <div className={formStyles.field}>
          <label htmlFor="name">Name</label>
          <input id="name" name="name" placeholder="My portfolio" required maxLength={60} defaultValue={state.values?.name} />
        </div>
        <div className={formStyles.field} style={{ flex: 2 }}>
          <label htmlFor="url">Address to check</label>
          <input id="url" name="url" type="url" placeholder="https://example.com" required defaultValue={state.values?.url} />
        </div>
      </div>
      {state.error && <span className={formStyles.error}>{state.error}</span>}
      {state.success && <span className={formStyles.success}>{state.success}</span>}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add website"}
        </Button>
      </div>
    </form>
  );
}

export function RunChecksButton() {
  const [state, action, pending] = useActionState<FormState>(runChecks, {});
  return (
    <form action={action} className={formStyles.inline}>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Checking…" : "Run checks now"}
      </Button>
      {state.error && <span className={formStyles.error}>{state.error}</span>}
      {state.success && <span className={formStyles.success}>{state.success}</span>}
    </form>
  );
}
