"use client";

import { Suspense, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Mail, Lock, ArrowRight } from "lucide-react";
import { LogoMark, PeopleWordmark } from "@/components/brand/logo";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await signIn("credentials", { email, password, redirect: false });

      if (result?.error) {
        setError("Email ou palavra-passe inválidos.");
        setLoading(false);
        return;
      }

      // Sem setLoading(false) aqui de propósito: o botão mantém-se em
      // "A entrar..." até a navegação para o dashboard estar concluída
      // (a própria página muda), em vez de voltar ao normal antes da
      // app ter realmente entrado.
      router.push(callbackUrl);
      router.refresh();
    } catch {
      setError("Não foi possível ligar ao servidor. Tente novamente.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-1">
      {/* Painel de marca */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-violet-700 p-12 text-white lg:flex">
        <div className="relative flex items-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 shadow-lg shadow-black/10 backdrop-blur-sm">
            <LogoMark className="h-8 w-8" />
          </span>
          <div className="flex items-baseline gap-2">
            <PeopleWordmark className="text-2xl" fourClassName="text-violet-200" />
            <span className="text-xs font-semibold uppercase tracking-wide text-violet-200/70">
              SGRH
            </span>
          </div>
        </div>

        <div className="relative">
          <h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight">
            Gestão de pessoas, num só sítio.
          </h2>
          <p className="mt-4 max-w-sm text-sm text-violet-100">
            Colaboradores, horários, picagens, férias, payroll e avaliações — no mesmo sistema.
          </p>
        </div>

        <p className="relative text-xs text-violet-200/70">
          SGRH · sgrh.people4people.pt
        </p>
      </div>

      {/* Painel de login */}
      <div className="flex flex-1 items-center justify-center bg-stone-50 px-6 py-12 dark:bg-stone-950">
        <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-8 shadow-[0_1px_3px_rgba(28,25,23,0.06)] dark:border-stone-800 dark:bg-stone-900 dark:shadow-none">
          <div className="mb-8 lg:hidden">
            <div className="mb-3 flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm shadow-violet-600/30">
                <LogoMark className="h-7 w-7" />
              </span>
              <div className="flex items-baseline gap-2">
                <PeopleWordmark className="text-xl" />
                <span className="text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
                  SGRH
                </span>
              </div>
            </div>
            <p className="text-xs font-medium uppercase tracking-wide text-violet-600 dark:text-violet-400">
              Menos processos, mais pessoas.
            </p>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            Entrar
          </h1>
          <p className="mt-1.5 mb-8 text-sm text-stone-500 dark:text-stone-400">
            Entre com a sua conta para aceder aos seus dados.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-stone-700 dark:text-stone-300">
                Email
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 dark:text-stone-400"
                />
                <input
                  type="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 py-2.5 pl-9 pr-3 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  placeholder="nome@empresa.pt"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-stone-700 dark:text-stone-300">
                Palavra-passe
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 dark:text-stone-400"
                />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 py-2.5 pl-9 pr-3 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  placeholder="••••••••"
                />
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-inset ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/20">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2.5 text-sm font-medium text-white shadow-sm shadow-violet-600/20 transition-colors hover:bg-violet-700 disabled:opacity-60"
            >
              {loading ? "A entrar..." : "Entrar"}
              {!loading && <ArrowRight size={15} />}
            </button>

            <p className="text-center text-xs text-stone-400 dark:text-stone-500">
              Esqueceu-se da password? Contacte o administrador do sistema.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
