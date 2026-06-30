import { setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { ThemeToggle } from '@/components/theme-toggle';

// Literal class strings so Tailwind's content scanner keeps them.
const COLORS: { name: string; bg: string; text: string; varName: string }[] = [
  { name: 'background', bg: 'bg-background', text: 'text-foreground', varName: '--background' },
  { name: 'foreground', bg: 'bg-foreground', text: 'text-background', varName: '--foreground' },
  { name: 'card', bg: 'bg-card', text: 'text-card-foreground', varName: '--card' },
  { name: 'popover', bg: 'bg-popover', text: 'text-popover-foreground', varName: '--popover' },
  { name: 'primary', bg: 'bg-primary', text: 'text-primary-foreground', varName: '--primary' },
  {
    name: 'secondary',
    bg: 'bg-secondary',
    text: 'text-secondary-foreground',
    varName: '--secondary',
  },
  { name: 'accent', bg: 'bg-accent', text: 'text-accent-foreground', varName: '--accent' },
  { name: 'muted', bg: 'bg-muted', text: 'text-muted-foreground', varName: '--muted' },
  {
    name: 'destructive',
    bg: 'bg-destructive',
    text: 'text-destructive-foreground',
    varName: '--destructive',
  },
  { name: 'border', bg: 'bg-border', text: 'text-foreground', varName: '--border' },
  { name: 'input', bg: 'bg-input', text: 'text-foreground', varName: '--input' },
  { name: 'ring', bg: 'bg-ring', text: 'text-primary-foreground', varName: '--ring' },
];

const TYPE_SCALE: { cls: string; label: string }[] = [
  { cls: 'text-xs', label: 'text-xs · 12px' },
  { cls: 'text-sm', label: 'text-sm · 14px' },
  { cls: 'text-base', label: 'text-base · 16px' },
  { cls: 'text-lg', label: 'text-lg · 18px' },
  { cls: 'text-xl', label: 'text-xl · 20px' },
  { cls: 'text-2xl', label: 'text-2xl · 24px' },
  { cls: 'text-3xl', label: 'text-3xl · 30px' },
  { cls: 'text-4xl', label: 'text-4xl · 36px' },
  { cls: 'text-5xl', label: 'text-5xl · 48px' },
];

const SPACING: { name: string; varName: string }[] = [
  { name: 'xs', varName: '--space-xs' },
  { name: 'sm', varName: '--space-sm' },
  { name: 'md', varName: '--space-md' },
  { name: 'lg', varName: '--space-lg' },
  { name: 'xl', varName: '--space-xl' },
  { name: '2xl', varName: '--space-2xl' },
  { name: '3xl', varName: '--space-3xl' },
];

const SHADOWS: { name: string; cls: string }[] = [
  { name: 'ds-sm', cls: 'shadow-ds-sm' },
  { name: 'ds-md', cls: 'shadow-ds-md' },
  { name: 'ds-lg', cls: 'shadow-ds-lg' },
  { name: 'ds-xl', cls: 'shadow-ds-xl' },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

export default async function StyleguidePage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  setRequestLocale(locale);

  return (
    <main id="main" className="container mx-auto max-w-5xl space-y-12 px-4 py-12">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Design tokens</h1>
          <p className="text-muted-foreground">
            Source of truth: <code>design-system/MASTER.md</code>. Toggle the theme to verify dark
            mode.
          </p>
        </div>
        <ThemeToggle />
      </header>

      <Section title="Colors">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {COLORS.map((c) => (
            <div key={c.name} className="overflow-hidden rounded-lg border border-border">
              <div className={`flex h-20 items-end p-2 ${c.bg} ${c.text}`}>
                <span className="text-xs font-medium capitalize">{c.name}</span>
              </div>
              <div className="bg-card px-2 py-1.5">
                <code className="text-xs text-muted-foreground">{c.varName}</code>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Typography">
        <div className="space-y-3 rounded-lg border border-border bg-card p-6">
          <p className="text-sm text-muted-foreground">Latin — Noto Sans</p>
          {TYPE_SCALE.map((t) => (
            <p key={t.cls} className={`${t.cls} font-semibold`}>
              Mobile Planet{' '}
              <span className="font-normal text-muted-foreground">— {t.label}</span>
            </p>
          ))}
          <hr className="border-border" />
          <p className="text-sm text-muted-foreground">Devanagari — Noto Sans Devanagari (mr)</p>
          <p lang="mr" className="text-3xl font-semibold">
            मोबाइल प्लॅनेट — विश्वासार्ह फोन
          </p>
          <p lang="mr" className="text-base text-muted-foreground">
            नवीन, रिफर्बिश्ड आणि बायबॅक स्मार्टफोन्स — प्रामाणिक किमतीत.
          </p>
        </div>
      </Section>

      <Section title="Spacing">
        <div className="space-y-3 rounded-lg border border-border bg-card p-6">
          {SPACING.map((s) => (
            <div key={s.name} className="flex items-center gap-4">
              <code className="w-16 shrink-0 text-xs text-muted-foreground">{s.name}</code>
              <div className="h-4 rounded bg-primary" style={{ width: `var(${s.varName})` }} />
              <code className="text-xs text-muted-foreground">{s.varName}</code>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Shadows">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          {SHADOWS.map((s) => (
            <div key={s.name} className={`rounded-lg bg-card p-6 text-center ${s.cls}`}>
              <code className="text-xs text-muted-foreground">{s.name}</code>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Radius">
        <div className="flex flex-wrap gap-6">
          {['rounded-sm', 'rounded-md', 'rounded-lg'].map((r) => (
            <div key={r} className="text-center">
              <div className={`h-20 w-20 border border-border bg-primary ${r}`} />
              <code className="text-xs text-muted-foreground">{r}</code>
            </div>
          ))}
        </div>
      </Section>

      <footer className="border-t border-border pt-6">
        <Link href="/" className="text-sm text-primary hover:underline">
          ← Back to home
        </Link>
      </footer>
    </main>
  );
}
