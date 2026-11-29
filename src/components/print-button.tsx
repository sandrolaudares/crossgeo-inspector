"use client";

import { Button } from "@/components/ui/button";

export function PrintButton() {
  return (
    <Button className="no-print h-10" type="button" onClick={() => window.print()}>
      Imprimir ou salvar PDF
    </Button>
  );
}
