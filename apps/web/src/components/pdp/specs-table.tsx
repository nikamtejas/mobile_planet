import type { ProductDetailDto } from '@mobile-planet/types';

export function SpecsTable({ product }: { product: ProductDetailDto }) {
  const rows: [string, string][] = [
    ['Brand', product.brand],
    [
      'Condition',
      product.condition === 'refurbished'
        ? `Refurbished${product.refurb ? ` · Grade ${product.refurb.grade}` : ''}`
        : 'New',
    ],
    ['Network', product.is5g ? '5G' : '4G'],
    ['RAM', product.ramOptions.map((r) => `${r}GB`).join(' / ') || '—'],
    ['Storage', product.storageOptions.map((s) => `${s}GB`).join(' / ') || '—'],
  ];

  // Real-world specifications (only the fields that are actually filled in).
  const s = product.specs;
  if (s) {
    const display = [
      s.displaySizeInch ? `${s.displaySizeInch}″` : '',
      s.displayType ?? '',
      s.refreshRateHz ? `${s.refreshRateHz} Hz` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    if (display) rows.push(['Display', display]);
    if (s.resolution) rows.push(['Resolution', s.resolution]);
    if (s.processor) rows.push(['Processor', s.processor]);
    if (s.rearCamera) rows.push(['Rear camera', s.rearCamera]);
    if (s.frontCamera) rows.push(['Front camera', s.frontCamera]);
    const battery = [
      s.batteryMah ? `${s.batteryMah} mAh` : '',
      s.chargingW ? `${s.chargingW}W charging` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    if (battery) rows.push(['Battery', battery]);
    if (s.os) rows.push(['Operating system', s.os]);
    if (s.weightG) rows.push(['Weight', `${s.weightG} g`]);
    if (s.sim) rows.push(['SIM', s.sim]);
    if (s.expandableStorage !== undefined) {
      rows.push(['Expandable storage', s.expandableStorage ? 'Yes' : 'No']);
    }
    if (s.nfc !== undefined) rows.push(['NFC', s.nfc ? 'Yes' : 'No']);
  }

  if (product.refurb?.warrantyDays) {
    rows.push(['Warranty', `${Math.round(product.refurb.warrantyDays / 30)} months`]);
  }
  if (product.ratingCount > 0) {
    rows.push(['Rating', `${product.ratingAvg.toFixed(1)} / 5 (${product.ratingCount})`]);
  }

  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-b border-border last:border-0">
            <th scope="row" className="w-40 py-3 text-left font-medium text-muted-foreground">
              {k}
            </th>
            <td className="py-3">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
