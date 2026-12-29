"use client";

import { useState } from "react";
import { Modal } from "@/components/modal";
import { Button } from "@/components/ui";
import { CreateCycleForm } from "./create-cycle-form";

export function NewCycleButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        Novo Ciclo
      </Button>

      <Modal open={open} onClose={() => setOpen(false)} title="Novo Ciclo">
        <CreateCycleForm />
      </Modal>
    </>
  );
}
