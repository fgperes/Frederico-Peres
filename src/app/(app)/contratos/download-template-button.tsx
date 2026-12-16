"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui";
import { buildContractTemplatePdfDoc, contractTemplatePdfFileName } from "@/lib/contract-template-pdf";

export function DownloadContractTemplateButton({ companyName }: { companyName: string | null }) {
  async function handleDownload() {
    const doc = await buildContractTemplatePdfDoc(companyName);
    doc.save(contractTemplatePdfFileName());
  }

  return (
    <Button onClick={handleDownload} variant="secondary">
      <Download size={14} /> Descarregar modelo
    </Button>
  );
}
