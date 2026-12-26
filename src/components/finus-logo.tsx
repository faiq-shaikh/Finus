import Image from "next/image";

export function FinusLogo({ stacked = false }: { stacked?: boolean }) {
  if (stacked) {
    return (
      <span className="finus-logo finus-logo-stacked">
        <Image src="/finus-logo.svg" alt="Finus" width={466} height={370} priority />
      </span>
    );
  }

  return (
    <span className="finus-logo finus-logo-horizontal">
      <Image src="/finus-mark.svg" alt="" width={38} height={38} priority />
      <span>Finus</span>
    </span>
  );
}
