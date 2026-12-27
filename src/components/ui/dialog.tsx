import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  return (
    <D.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <D.Portal container={document.querySelector<HTMLElement>(".app")}>
        <D.Overlay className="shade" />
        <D.Content aria-describedby={undefined} className="sheet stack">
          <div className="line">
            <D.Title>{title}</D.Title>
            <D.Close aria-label="Close">
              <X />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
