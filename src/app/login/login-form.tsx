"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loginAction } from "./actions";

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="mt-8 flex flex-col gap-5"
      action={async (formData) => {
        setPending(true);
        setError(null);
        const result = await loginAction(formData);
        if (result?.error) setError(result.error);
        setPending(false);
      }}
    >
      <label className="flex cursor-pointer flex-col gap-2 text-[18px] font-medium leading-7 text-text">
        Email
        <Input name="email" type="email" required autoComplete="username" disabled={pending} />
      </label>
      <label className="flex cursor-pointer flex-col gap-2 text-[18px] font-medium leading-7 text-text">
        Password
        <Input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="current-password"
          disabled={pending}
        />
      </label>
      {error ? <p className="text-[18px] leading-7 text-danger">{error}</p> : null}
      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {pending ? "Signing in" : "Sign in"}
      </Button>
    </form>
  );
}
