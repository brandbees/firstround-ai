"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { loginAction } from "./actions";

export function LoginForm() {
  const [pending, setPending] = useState(false);
  const { toast } = useToast();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const formData = new FormData(event.currentTarget);
    const result = await loginAction(formData);
    if (result?.error) {
      toast(result.error, "error");
      setPending(false);
    }
  }

  return (
    <form className="mt-8 flex flex-col gap-5" onSubmit={onSubmit}>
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
      <Button type="submit" disabled={pending} className="mt-1 w-full gap-2">
        {pending ? <Spinner /> : null}
        {pending ? "Signing in" : "Sign in"}
      </Button>
    </form>
  );
}
