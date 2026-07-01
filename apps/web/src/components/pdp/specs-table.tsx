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
