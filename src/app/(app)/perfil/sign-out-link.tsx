"use client";

import { signOut } from "next-auth/react";

export function SignOutLink() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/login" })}
      className="text-sm font-medium text-rose-700 hover:underline dark:text-rose-400"
    >
      Terminar sessão
    </button>
  );
}
