import { LocalityFields } from "@/components/LocalityFields";

export function DeliveryCoverage() {
  return (
    <section
      id="test-delivery-area"
      className="admin-card catalog-admin-form admin-coverage"
    >
      <h2>Test an address</h2>
      <div className="catalog-admin-toolbar">
        <LocalityFields admin />
      </div>
    </section>
  );
}
