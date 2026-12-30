import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card } from "@/components/ui";
import { ROLE_LABELS } from "@/lib/roles";
import { AvatarPicker } from "./avatar-picker";
import { AppearanceToggle } from "./appearance-toggle";
import { SignOutLink } from "./sign-out-link";
import { ChangePasswordForm } from "../alterar-password/change-password-form";
import { UserRound } from "lucide-react";

export default async function PerfilPage() {
  const user = await requireUser();
  const dbUser = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { name: true, email: true, avatarKey: true, avatarImage: true, mustChangePassword: true },
  });

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader icon={UserRound} title="O Meu Perfil" />

      <Card className="mb-6">
        <AvatarPicker
          name={dbUser.name}
          email={dbUser.email}
          roleLabel={user.realRoles.map((r) => ROLE_LABELS[r]).join(", ")}
          currentAvatarKey={dbUser.avatarKey}
          currentAvatarImage={dbUser.avatarImage}
        />
      </Card>

      <Card className="mb-6">
        <h2 className="mb-1 text-sm font-semibold text-stone-900 dark:text-stone-100">
          Alterar password
        </h2>
        <p className="mb-4 text-sm text-stone-500 dark:text-stone-400">
          Depois de guardar, terá de iniciar sessão novamente.
        </p>
        <ChangePasswordForm forced={dbUser.mustChangePassword} />
      </Card>

      <Card className="mb-6">
        <h2 className="mb-1 text-sm font-semibold text-stone-900 dark:text-stone-100">Aparência</h2>
        <p className="mb-4 text-sm text-stone-500 dark:text-stone-400">
          Tema claro ou escuro neste dispositivo.
        </p>
        <AppearanceToggle />
      </Card>

      <SignOutLink />
    </div>
  );
}
