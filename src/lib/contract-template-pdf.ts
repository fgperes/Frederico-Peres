// Modelo descarregável de contrato de trabalho — esqueleto em branco com
// as cláusulas e campos habituais (identificação das partes, funções,
// retribuição, horário, duração, assinaturas), para a equipa de RH
// preencher fora da aplicação. Corre só no browser (botão "Descarregar
// modelo"), por isso importa o jsPDF dinamicamente como no recibo de
// vencimento (ver payslip-pdf.ts).

const MARGIN = 20;
const PAGE_WIDTH = 210;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const FIELDS: { label: string; blank: boolean }[] = [
  { label: "Entre:", blank: false },
  { label: "[Nome da empresa], com sede em [morada], NIPC [____________], como primeira outorgante,", blank: false },
  { label: "e", blank: false },
  { label: "[Nome do colaborador], portador do documento de identificação nº [____________], contribuinte fiscal nº [____________], residente em [morada], como segunda outorgante,", blank: false },
  { label: "é celebrado o presente contrato de trabalho, que se rege pelas cláusulas seguintes:", blank: false },
];

const CLAUSES: { title: string; body: string }[] = [
  { title: "1ª — Função", body: "A segunda outorgante exercerá as funções de [função/categoria profissional], sob a autoridade e direção da primeira outorgante." },
  { title: "2ª — Local de trabalho", body: "O local de trabalho é [morada do local de trabalho], sem prejuízo de deslocações inerentes às funções." },
  { title: "3ª — Duração do contrato", body: "O presente contrato é celebrado [sem termo / a termo certo, pelo período de ____ meses, com início em __/__/____ e termo em __/__/____]." },
  { title: "4ª — Período experimental", body: "O período experimental é de ____ dias, contados a partir da data de início de funções." },
  { title: "5ª — Horário de trabalho", body: "O horário de trabalho é de ____ horas semanais, distribuídas de acordo com o horário em vigor na empresa." },
  { title: "6ª — Retribuição", body: "A retribuição base mensal é de ____________ €, acrescida de subsídio de alimentação de ____________ € por dia de trabalho efetivo." },
  { title: "7ª — Férias", body: "O colaborador tem direito ao período de férias remuneradas previsto na lei geral do trabalho." },
  { title: "8ª — Disposições finais", body: "Em tudo o que não estiver previsto neste contrato aplica-se o disposto na legislação laboral em vigor." },
];

export function contractTemplatePdfFileName(): string {
  return "modelo_contrato_trabalho.pdf";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tipo do jsPDF só é conhecido depois do import() dinâmico
export async function buildContractTemplatePdfDoc(companyName: string | null): Promise<any> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF();

  let y = MARGIN;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("Modelo de Contrato de Trabalho", PAGE_WIDTH / 2, y, { align: "center" });
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text(companyName ?? "Modelo — preencher antes de assinar", PAGE_WIDTH / 2, y, { align: "center" });
  y += 10;

  doc.setTextColor(20);
  doc.setFontSize(10);
  for (const field of FIELDS) {
    const lines = doc.splitTextToSize(field.label, CONTENT_WIDTH);
    doc.text(lines, MARGIN, y);
    y += lines.length * 5 + 2;
  }

  y += 4;
  for (const clause of CLAUSES) {
    if (y > 260) {
      doc.addPage();
      y = MARGIN;
    }
    doc.setFont("helvetica", "bold");
    doc.text(clause.title, MARGIN, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(clause.body, CONTENT_WIDTH);
    doc.text(lines, MARGIN, y);
    y += lines.length * 5 + 4;
  }

  y += 10;
  if (y > 250) {
    doc.addPage();
    y = MARGIN;
  }
  doc.text("Data: __/__/____", MARGIN, y);
  y += 16;
  doc.text("_______________________________", MARGIN, y);
  doc.text("_______________________________", MARGIN + CONTENT_WIDTH / 2, y);
  y += 5;
  doc.setFontSize(8.5);
  doc.text("A primeira outorgante", MARGIN, y);
  doc.text("A segunda outorgante", MARGIN + CONTENT_WIDTH / 2, y);

  return doc;
}
