import { useMemo, useState, type ReactNode } from 'react';
import type { AttrValue, Care, RecOptions } from '../../api/types';
import { Button } from '../ui';
import { Icon } from '../ui/Icon';
import { cx, money } from '../../lib/format';

export interface Answers {
  category?: Care;
  type?: string | null;
  benefits: string[];
  preferences: string[];
  budget?: number | null; // rupees; null = no limit
  complexity?: 'simple' | 'complete';
}
export const EMPTY_ANSWERS: Answers = { benefits: [], preferences: [] };

type StepId = 'category' | 'type' | 'benefits' | 'preferences' | 'budget' | 'complexity';
interface StepDef { id: StepId; title: string; help: string; optional: boolean }

const CARE_META: Record<Care, { label: string; icon: string; blurb: string }> = {
  skincare: { label: 'Skincare', icon: 'drop', blurb: 'Cleansers, serums, moisturisers, SPF' },
  haircare: { label: 'Haircare', icon: 'leaf', blurb: 'Shampoo, conditioner, scalp care' },
  bodycare: { label: 'Bodycare', icon: 'sparkle', blurb: 'Washes, lotions, oils' },
};

/** Budget presets derived from the real price range of the selected category. */
export function budgetPresets(minPaise: number, maxPaise: number, total: boolean): number[] {
  const min = Math.ceil(minPaise / 100);
  const max = Math.ceil(maxPaise / 100);
  const base = total ? [1000, 1500, 2000, 3000, 4000, 5000] : [500, 750, 1000, 1500, 2000];
  const filtered = base.filter((b) => b >= min && (total || b < max));
  return filtered.length ? filtered.slice(0, 4) : [Math.max(min, 1)];
}

function Choice({ selected, onClick, children, multi, className }: { selected: boolean; onClick: () => void; children: ReactNode; multi?: boolean; className?: string }) {
  return (
    <button type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={selected} onClick={onClick}
      className={cx('flex items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-left text-[15px] transition', selected ? 'border-forest bg-forest text-ivory shadow-soft' : 'border-line bg-white/70 text-forest hover:border-forest/50', className)}>
      <span className="flex-1">{children}</span>
      <span className={cx('grid h-5 w-5 shrink-0 place-items-center border', multi ? 'rounded-md' : 'rounded-full', selected ? 'border-ivory bg-ivory text-forest' : 'border-line')}>{selected && <Icon name="check" className="h-3.5 w-3.5" />}</span>
    </button>
  );
}

export function Questionnaire({ options, mode, initial, onComplete, startInReview }: { options: RecOptions; mode: 'finder' | 'routine'; initial: Answers; onComplete: (a: Answers) => void; startInReview?: boolean }) {
  const [a, setA] = useState<Answers>(initial);
  const [stepIdx, setStepIdx] = useState(initial.category ? 1 : 0);
  // "Edit answers" from the results page reopens the summary so any answer can be changed directly.
  const [reviewing, setReviewing] = useState(!!startInReview && !!initial.category);
  const cat = a.category ? options[a.category] : undefined;
  const typeOptions: AttrValue[] = (a.category === 'haircare' ? cat?.hair_type : cat?.skin_type)?.filter((t) => t.value !== 'all') || [];

  const steps: StepDef[] = useMemo(() => {
    const s: StepDef[] = [{ id: 'category', title: 'What are you shopping for?', help: 'Choose one category to start.', optional: false }];
    if (!a.category || typeOptions.length) s.push({ id: 'type', title: a.category === 'haircare' ? 'How would you describe your hair and scalp?' : 'How would you describe your skin?', help: 'Pick the closest match, or skip if you’re not sure.', optional: true });
    s.push({ id: 'benefits', title: 'What would you like your products to do?', help: 'Choose up to three.', optional: true });
    if (!a.category || cat?.preference.length) s.push({ id: 'preferences', title: 'Any formulation preferences?', help: 'We only show preferences recorded on our products.', optional: true });
    s.push({ id: 'budget', title: mode === 'routine' ? 'What’s your budget for the whole routine?' : 'What’s your budget per product?', help: 'We won’t recommend anything above it without asking.', optional: true });
    if (mode === 'routine') s.push({ id: 'complexity', title: 'How involved should your routine be?', help: 'You can change this later.', optional: false });
    return s;
  }, [a.category, typeOptions.length, cat?.preference.length, mode]);

  const step = steps[Math.min(stepIdx, steps.length - 1)];
  const progress = Math.round(((reviewing ? steps.length : stepIdx) / steps.length) * 100);

  const canContinue = step.id === 'category' ? !!a.category : step.id === 'complexity' ? !!a.complexity : true;
  const next = () => { if (stepIdx + 1 >= steps.length) setReviewing(true); else setStepIdx(stepIdx + 1); };
  const back = () => { if (reviewing) { setReviewing(false); return; } setStepIdx(Math.max(0, stepIdx - 1)); };
  const skip = () => {
    if (step.id === 'type') setA({ ...a, type: null });
    if (step.id === 'benefits') setA({ ...a, benefits: [] });
    if (step.id === 'preferences') setA({ ...a, preferences: [] });
    if (step.id === 'budget') setA({ ...a, budget: null });
    next();
  };
  const restart = () => { setA({ ...EMPTY_ANSWERS }); setStepIdx(0); setReviewing(false); };
  const toggle = (k: 'benefits' | 'preferences', v: string, max = 6) => {
    const cur = a[k];
    setA({ ...a, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : cur.length >= max ? cur : [...cur, v] });
  };

  const label = (list: AttrValue[] | undefined, v: string) => list?.find((x) => x.value === v)?.label || v;
  const summary: { id: StepId; label: string; value: string }[] = [
    { id: 'category', label: 'Category', value: a.category ? CARE_META[a.category].label : '—' },
    ...(steps.some((s) => s.id === 'type') ? [{ id: 'type' as StepId, label: a.category === 'haircare' ? 'Hair type' : 'Skin type', value: a.type ? label(typeOptions, a.type) : 'Not specified' }] : []),
    { id: 'benefits', label: 'Benefits', value: a.benefits.length ? a.benefits.map((b) => label(cat?.benefit, b)).join(', ') : 'Any' },
    ...(steps.some((s) => s.id === 'preferences') ? [{ id: 'preferences' as StepId, label: 'Preferences', value: a.preferences.length ? a.preferences.map((p) => label(cat?.preference, p)).join(', ') : 'None' }] : []),
    { id: 'budget', label: 'Budget', value: a.budget ? `Up to ${money(a.budget * 100)}${mode === 'routine' ? ' total' : ' each'}` : 'No limit' },
    ...(mode === 'routine' ? [{ id: 'complexity' as StepId, label: 'Routine', value: a.complexity === 'complete' ? 'Complete' : 'Simple' }] : []),
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-8">
        <div className="mb-2 flex items-center justify-between text-[13px] text-mist">
          <span>{reviewing ? 'Review your answers' : `Question ${stepIdx + 1} of ${steps.length}`}</span>
          {(stepIdx > 0 || reviewing) && <button onClick={restart} className="font-semibold text-forest underline underline-offset-2">Start over</button>}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-ivory-deep" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Questionnaire progress">
          <div className="h-full rounded-full bg-forest transition-all duration-500" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {reviewing ? (
        <div className="animate-rise">
          <h2 className="font-serif text-3xl font-light text-forest sm:text-4xl">Here’s what you told us</h2>
          <dl className="mt-6 divide-y divide-line rounded-3xl bg-ivory-card ring-1 ring-line">
            {summary.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-4 px-5 py-4">
                <div><dt className="text-[12px] font-semibold uppercase tracking-wider text-mist">{s.label}</dt><dd className="mt-0.5 text-[15px] text-forest">{s.value}</dd></div>
                <button onClick={() => { setReviewing(false); setStepIdx(steps.findIndex((x) => x.id === s.id)); }} className="text-sm font-semibold text-forest underline underline-offset-2" aria-label={`Edit ${s.label}`}>Edit</button>
              </div>
            ))}
          </dl>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button variant="ghost" onClick={back}><Icon name="arrow-left" className="h-4 w-4" />Back</Button>
            <Button size="lg" className="flex-1" onClick={() => onComplete(a)}>{mode === 'routine' ? 'Build my routine' : 'Show my matches'}<Icon name="arrow-right" className="h-4 w-4" /></Button>
          </div>
        </div>
      ) : (
        <div key={step.id} className="animate-rise">
          <h2 className="font-serif text-3xl font-light leading-tight text-forest sm:text-4xl">{step.title}</h2>
          <p className="mt-2 text-sm text-mist">{step.help}{step.optional && ' (Optional)'}</p>

          <div className="mt-7 grid gap-3 sm:grid-cols-2" role={step.id === 'benefits' || step.id === 'preferences' ? 'group' : 'radiogroup'} aria-label={step.title}>
            {step.id === 'category' && (Object.keys(CARE_META) as Care[]).filter((c) => options[c]?.product_count).map((c) => (
              <Choice key={c} selected={a.category === c} onClick={() => setA({ ...EMPTY_ANSWERS, complexity: a.complexity, category: c })} className="sm:col-span-2">
                <span className="flex items-center gap-4"><Icon name={CARE_META[c].icon} className="h-6 w-6 opacity-80" /><span><span className="block font-semibold">{CARE_META[c].label}</span><span className="text-[13px] opacity-75">{CARE_META[c].blurb}</span></span></span>
              </Choice>
            ))}
            {step.id === 'type' && typeOptions.map((t) => <Choice key={t.value} selected={a.type === t.value} onClick={() => setA({ ...a, type: a.type === t.value ? null : t.value })}>{t.label}</Choice>)}
            {step.id === 'benefits' && (cat?.benefit || []).map((b) => <Choice key={b.value} multi selected={a.benefits.includes(b.value)} onClick={() => toggle('benefits', b.value, 3)}>{b.label}</Choice>)}
            {step.id === 'preferences' && (cat?.preference || []).map((p) => <Choice key={p.value} multi selected={a.preferences.includes(p.value)} onClick={() => toggle('preferences', p.value)}>{p.label}</Choice>)}
            {step.id === 'budget' && cat && (
              <>
                {budgetPresets(cat.price.min, cat.price.max, mode === 'routine').map((b) => <Choice key={b} selected={a.budget === b} onClick={() => setA({ ...a, budget: b })}>Up to {money(b * 100)}</Choice>)}
                <Choice selected={a.budget === null} onClick={() => setA({ ...a, budget: null })}>No limit</Choice>
                <div className="sm:col-span-2">
                  <label htmlFor="custom-budget" className="mb-1.5 block text-[13px] font-semibold text-forest">Or enter an amount (₹)</label>
                  <input id="custom-budget" inputMode="numeric" value={a.budget ?? ''} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, '')); setA({ ...a, budget: n > 0 ? Math.min(n, 100000) : null }); }}
                    className="h-11 w-full rounded-xl border border-line bg-white/70 px-4 text-[15px] focus:border-forest focus:outline-none" placeholder="e.g. 1200" />
                  <p className="mt-1.5 text-[13px] text-mist">Prices in this category range from {money(cat.price.min)} to {money(cat.price.max)}.</p>
                </div>
              </>
            )}
            {step.id === 'complexity' && (
              <>
                <Choice selected={a.complexity === 'simple'} onClick={() => setA({ ...a, complexity: 'simple' })}><span className="block font-semibold">Simple</span><span className="text-[13px] opacity-75">Just the essentials</span></Choice>
                <Choice selected={a.complexity === 'complete'} onClick={() => setA({ ...a, complexity: 'complete' })}><span className="block font-semibold">Complete</span><span className="text-[13px] opacity-75">Essentials plus targeted treatments</span></Choice>
              </>
            )}
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            {stepIdx > 0 && <Button variant="ghost" onClick={back}><Icon name="arrow-left" className="h-4 w-4" />Back</Button>}
            <div className="ml-auto flex gap-3">
              {step.optional && <Button variant="secondary" onClick={skip}>Skip</Button>}
              <Button onClick={next} disabled={!canContinue}>Continue<Icon name="arrow-right" className="h-4 w-4" /></Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export const toRequest = (a: Answers) => ({
  category: a.category,
  type: a.type || null,
  benefits: a.benefits,
  preferences: a.preferences,
  budget_max_rupees: a.budget || null,
  ...(a.complexity ? { complexity: a.complexity } : {}),
});
