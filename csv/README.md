# Product import files (CSV / Excel)

Upload these from **Admin → Catalog → Bulk import (CSV / Excel)**. Both formats use the
same columns; for Excel (`.xlsx`) the **first worksheet** is read and row 1 must be the
header row.

Files in this folder:

| File | What it shows |
| --- | --- |
| `products-sample.csv` | 3 new phones (8 variants) with full specifications |
| `refurb-products-sample.csv` | 2 refurbished phones with grade, warranty and inspection report |
| `products-sample.xlsx` | The same data as `products-sample.csv`, as an Excel workbook |

## How rows work

- **One row = one variant** (a colour + RAM + storage combination).
- Rows sharing the same `slug` group into **one product**; product-level columns
  (title, description, specs, refurb…) are read from the first row of the group.
- Re-importing the same `slug`/`sku` **updates** the existing product/variant (upsert) —
  safe to run repeatedly.
- `brandSlug` and `categorySlug` must already exist (seeded brands: `apple`, `samsung`,
  `xiaomi`, `realme`, `oneplus`, `oppo`, `vivo`; categories: `budget`, `mid-range`,
  `premium`, `flagship`).

## Column reference

### Product (from the group's first row)

| Column | Required | Example | Notes |
| --- | --- | --- | --- |
| `slug` | ✔ | `redmi-note-13-pro` | kebab-case, groups rows into a product |
| `title` | ✔ | `Xiaomi Redmi Note 13 Pro 5G` | |
| `description` | ✔ | `200MP camera…` | quote it if it contains commas |
| `brandSlug` | ✔ | `xiaomi` | must exist |
| `categorySlug` | | `mid-range` | must exist if provided |
| `condition` | ✔ | `new` / `refurbished` | |
| `is5g` | | `true` / `false` | blank = false |
| `tags` | | `"midrange,camera"` | comma-separated, quoted |

### Refurbished only (required when `condition=refurbished`)

| Column | Required | Example | Notes |
| --- | --- | --- | --- |
| `refurbGrade` | ✔ | `A` / `B` / `C` | |
| `warrantyDays` | ✔ | `365` | |
| `checkReport` | | `42-point inspection passed; battery health 92%` | shown on the PDP |

### Specifications (all optional — power the PDP specs table and Compare)

| Column | Example | Column | Example |
| --- | --- | --- | --- |
| `displaySizeInch` | `6.67` | `batteryMah` | `5100` |
| `displayType` | `AMOLED` | `chargingW` | `67` |
| `refreshRateHz` | `120` | `os` | `Android 14` |
| `resolution` | `1220 × 2712` | `weightG` | `187` |
| `processor` | `Snapdragon 7s Gen 2` | `sim` | `Dual nano SIM` |
| `rearCamera` | `200MP + 8MP + 2MP` | `expandableStorage` | `true` / `false` |
| `frontCamera` | `16MP` | `nfc` | `true` / `false` |

### Variant (every row)

| Column | Required | Example | Notes |
| --- | --- | --- | --- |
| `color` | ✔ | `Midnight Black` | |
| `ramGb` | ✔ | `8` | |
| `storageGb` | ✔ | `256` | |
| `mrp` | ✔ | `2899900` | **paise** (₹28,999 → 2899900) |
| `price` | ✔ | `2599900` | **paise**, must be ≤ mrp |
| `stock` | ✔ | `18` | warehouse stock |
| `sku` | ✔ | `RN13P-8-256-BLK` | unique across the catalog |

> **Prices are in paise** (₹1 = 100 paise). Blank cells mean "not provided" — optional
> columns can be left empty or omitted entirely.
