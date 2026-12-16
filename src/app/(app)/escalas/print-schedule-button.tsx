"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui";

// Imprime a página atual (grelha de escalas) tal como está no ecrã —
// alternativa rápida ao PDF para quem só quer imprimir diretamente.
export function PrintScheduleButton() {
  return (
    <Button variant="secondary" onClick={() => window.print()}>
      <Printer size={14} />
      Imprimir
    </Button>
  );
}
