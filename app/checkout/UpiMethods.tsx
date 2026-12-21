import { CopyMerchant } from "./pay/[id]/CopyMerchant";
import { money } from "@/lib/storefrontCatalog";

type Props = { uri: string; qr: string; id: string; name: string; paise: number };

export function UpiMethods({ uri, qr, id, name, paise }: Props) {
  return <>
    <div className="upi-methods">
      {qr && <div className="prepaid-qr">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="Scan to pay the exact order total via UPI" width={240} height={240} />
        <a className="home-text-link" href={qr} download="taazivo-upi-qr.png">Save QR</a>
      </div>}
      <div className="upi-recipient">
        <h3>{qr ? "Scan the QR or pay by UPI ID" : "Pay by UPI ID"}</h3>
        <p>Check the recipient and amount in your UPI app before paying.</p>
        <strong>{name} · ₹{money(paise / 100)}</strong>
        <span>{id}</span>
        <CopyMerchant value={id} />
        {uri && <a href={uri} className="home-button home-secondary prepaid-upi-app">Open UPI app</a>}
      </div>
    </div>
    <p>If the app declines payment, check your bank statement first. If money was debited or the transfer is pending, do not pay again. Otherwise, {qr ? "scan the QR or " : ""}enter the UPI ID and exact amount in your app.</p>
  </>;
}
