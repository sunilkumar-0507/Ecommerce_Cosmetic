import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { recApi } from '../api/store';
import type { Product, RecItem, RoutineResponse } from '../api/types';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Container, EmptyState, ErrorState, Eyebrow, Price, Select, Skeleton } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { EMPTY_ANSWERS, Questionnaire, toRequest, type Answers } from '../components/finder/Questionnaire';
import { Disclaimer, Reasons } from './FindProducts';
import { cx, money } from '../lib/format';

interface Slot { step: string; label: string; essential: boolean; options: RecItem[]; chosen: number | null }

/** Variant to add for a routine pick: the cheapest in-stock size (matches the price shown). */
const variantFor = (p: Product) => (p.has_variants ? [...p.variants].filter((v) => v.in_stock).sort((a, b) => a.price - b.price)[0]?.id ?? null : null);

function toSlots(r: RoutineResponse): Slot[] {
  return r.routine.map((s) => {
    const options = [...(s.selected ? [s.selected] : []), ...s.alternatives];
    return { step: s.step, label: s.label, essential: s.essential, options, chosen: s.selected ? 0 : null };
  });
}

function StepCard({ slot, index, onReplace, onRemove, onRestore }: { slot: Slot; index: number; onReplace: (i: number) => void; onRemove: () => void; onRestore: () => void }) {
  const item = slot.chosen != null ? slot.options[slot.chosen] : null;
  const p = item?.product;
  return (
    <li className="rounded-3xl bg-ivory-card p-5 ring-1 ring-line sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-forest text-xs font-bold text-ivory">{index + 1}</span>
        <p className="font-serif text-lg text-forest">{slot.label}</p>
        {!slot.essential && <Badge tone="sage">Optional</Badge>}
        {p?.routine_time && <Badge tone="neutral">{p.routine_time === 'both' ? 'AM & PM' : p.routine_time.toUpperCase()}</Badge>}
      </div>
      {p ? (
        <div className="flex flex-col gap-5 sm:flex-row">
          <Link to={`/products/${p.slug}`} className="shrink-0"><img src={p.image?.url} alt={p.image?.alt || p.name} className="h-40 w-full rounded-2xl bg-ivory-deep object-cover sm:h-36 sm:w-32" /></Link>
          <div className="min-w-0 flex-1">
            <Link to={`/products/${p.slug}`} className="font-serif text-xl text-forest hover:underline">{p.name}</Link>
            <p className="mt-1 text-sm text-mist">{p.short_description}</p>
            <div className="mt-2"><Price price={p.price} compareAt={p.compare_at} from={p.price_from} /></div>
            <Reasons item={item!} />
            <div className="mt-4 flex flex-wrap items-end gap-3">
              {slot.options.length > 1 && (
                <Select aria-label={`Replace ${slot.label} product`} value={String(slot.chosen)} onChange={(e) => onReplace(Number(e.target.value))} className="w-full sm:w-72">
                  {slot.options.map((o, i) => <option key={o.product.id} value={i}>{i === slot.chosen ? 'Current: ' : 'Swap to: '}{o.product.name} · {money(o.product.price)}</option>)}
                </Select>
              )}
              <Button variant="ghost" size="sm" onClick={onRemove}><Icon name="trash" className="h-4 w-4" />Remove step</Button>
              <Link to={`/products/${p.slug}`} className="text-sm font-semibold text-forest underline underline-offset-2">Product details</Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ivory-deep/60 px-4 py-3 text-sm text-mist">
          <span>{slot.options.length ? 'Removed from your routine.' : 'No matching product is available for this step right now.'}</span>
          {slot.options.length > 0 && <Button variant="secondary" size="sm" onClick={onRestore}>Add back</Button>}
        </div>
      )}
    </li>
  );
}

export default function RoutineBuilder() {
  useSeo({ title: 'Build your routine — Qirevane', description: 'Answer six quick questions and get a simple or complete routine built from real Qirevane products, within your budget.' });
  const options = useAsync(() => recApi.options(), []);
  const { addMany, setOpen } = useCart();
  const toast = useToast();
  const [answers, setAnswers] = useState<Answers>({ ...EMPTY_ANSWERS, complexity: 'simple' });
  const [phase, setPhase] = useState<'quiz' | 'results'>('quiz');
  const [data, setData] = useState<RoutineResponse | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [adding, setAdding] = useState(false);
  const [quizKey, setQuizKey] = useState(0);
  const [addResult, setAddResult] = useState<{ added: number; failed: { name: string; error?: string }[] } | null>(null);

  const run = async (a: Answers) => {
    setAnswers(a); setPhase('results'); setLoading(true); setError(null); setAddResult(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try { const r = await recApi.routine(toRequest(a)); setData(r); setSlots(toSlots(r)); } catch (e) { setError(e as Error); } finally { setLoading(false); }
  };
  useEffect(() => { setAddResult(null); }, [slots]);

  const chosen = slots.filter((s) => s.chosen != null).map((s) => ({ slot: s, item: s.options[s.chosen!] }));
  const total = chosen.reduce((sum, c) => sum + c.item.product.price, 0);
  const budget = data?.budgetPaise ?? null;
  const overBudget = budget != null && total > budget;
  // AM/PM grouping only when every chosen product has recorded timing data.
  const schedule = useMemo(() => {
    if (!chosen.length || !chosen.every((c) => c.item.product.routine_time)) return null;
    return {
      am: chosen.filter((c) => ['am', 'both'].includes(c.item.product.routine_time!)),
      pm: chosen.filter((c) => ['pm', 'both'].includes(c.item.product.routine_time!)),
    };
  }, [chosen]);

  const setChosen = (i: number, v: number | null) => setSlots((s) => s.map((x, j) => (j === i ? { ...x, chosen: v } : x)));

  const addAll = async () => {
    setAdding(true);
    try {
      const r = await addMany(chosen.map((c) => ({ product_id: c.item.product.id, variant_id: variantFor(c.item.product), quantity: 1 })));
      const failed = r.failed.map((f) => ({ name: chosen.find((c) => c.item.product.id === f.product_id)?.item.product.name || 'An item', error: f.error }));
      setAddResult({ added: r.added, failed });
      if (r.added) { toast(`${r.added} product${r.added === 1 ? '' : 's'} added to your bag`); if (!failed.length) setOpen(true); }
      if (failed.length) toast(`${failed.length} item${failed.length === 1 ? '' : 's'} could not be added`, 'error');
    } catch (e) { toast((e as Error).message, 'error'); } finally { setAdding(false); }
  };

  return (
    <div>
      <div className="bg-forest text-ivory">
        <Container className="py-12 text-center sm:py-16">
          <Eyebrow className="text-sage">Routine builder</Eyebrow>
          <h1 className="font-serif text-4xl font-light sm:text-5xl">Build your routine</h1>
          <p className="mx-auto mt-3 max-w-xl text-[15px] text-ivory/75">Six quick questions. We’ll arrange real, in-stock products into steps — within your budget — and explain every pick.</p>
        </Container>
      </div>
      <Container className="py-12 sm:py-16">
        {options.loading ? <div className="mx-auto max-w-2xl space-y-4"><Skeleton className="h-2" /><Skeleton className="h-12 w-3/4" /><Skeleton className="h-40" /></div>
          : options.error ? <ErrorState error={options.error} onRetry={options.reload} />
          : phase === 'quiz' ? <Questionnaire key={quizKey} options={options.data!} mode="routine" initial={answers} onComplete={run} startInReview={!!data} />
          : loading ? <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-3xl" />)}</div>
          : error ? <ErrorState error={error} onRetry={() => run(answers)} />
          : data && (
            <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
              <div>
                <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <Eyebrow>Your {answers.complexity === 'complete' ? 'complete' : 'simple'} routine</Eyebrow>
                    <h2 className="font-serif text-3xl font-light text-forest">{chosen.length ? `${chosen.length} step${chosen.length === 1 ? '' : 's'}, chosen for you` : 'We couldn’t fill this routine'}</h2>
                  </div>
                  <div className="flex gap-2"><Button variant="secondary" size="sm" onClick={() => { setQuizKey((k) => k + 1); setPhase('quiz'); }}><Icon name="edit" className="h-4 w-4" />Edit answers</Button><Button variant="ghost" size="sm" onClick={() => { setAnswers({ ...EMPTY_ANSWERS, complexity: 'simple' }); setQuizKey((k) => k + 1); setPhase('quiz'); }}>Start over</Button></div>
                </div>
                {data.notes.length > 0 && (
                  <ul className="mb-6 space-y-2 rounded-2xl bg-[#FBEFD5] px-5 py-4 text-sm text-[#7A5410]" role="status">
                    {data.notes.map((n) => <li key={n} className="flex gap-2"><Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />{n}</li>)}
                  </ul>
                )}
                {slots.length === 0 ? <EmptyState title="No steps available" body="Try another category." /> : (
                  <ol className="space-y-4">{slots.map((s, i) => <StepCard key={s.step} slot={s} index={i} onReplace={(v) => setChosen(i, v)} onRemove={() => setChosen(i, null)} onRestore={() => setChosen(i, 0)} />)}</ol>
                )}
              </div>

              <aside className="h-fit space-y-5 rounded-3xl bg-ivory-card p-6 ring-1 ring-line lg:sticky lg:top-28" aria-label="Routine summary">
                <h2 className="font-serif text-xl text-forest">Routine total</h2>
                <div className="flex items-baseline justify-between"><span className="text-sm text-mist">{chosen.length} product{chosen.length === 1 ? '' : 's'}</span><span className="text-2xl font-semibold text-forest">{money(total)}</span></div>
                {budget != null && (
                  <div>
                    <div className="h-2 overflow-hidden rounded-full bg-ivory-deep"><div className={cx('h-full rounded-full', overBudget ? 'bg-clay' : 'bg-moss')} style={{ width: `${Math.min(100, (total / budget) * 100)}%` }} /></div>
                    <p className={cx('mt-2 text-[13px]', overBudget ? 'font-semibold text-clay-dark' : 'text-mist')}>{overBudget ? `${money(total - budget)} over your ${money(budget)} budget after your changes.` : `${money(budget - total)} left of your ${money(budget)} budget.`}</p>
                  </div>
                )}
                {schedule && (
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    {(['am', 'pm'] as const).map((t) => (
                      <div key={t} className="rounded-2xl bg-sage-wash p-3">
                        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-moss"><Icon name={t === 'am' ? 'sun' : 'moon'} className="h-3.5 w-3.5" />{t === 'am' ? 'Morning' : 'Evening'}</p>
                        <ol className="space-y-1 text-[13px] text-forest">{schedule[t].map((c) => <li key={c.slot.step}>{c.slot.label}</li>)}</ol>
                      </div>
                    ))}
                  </div>
                )}
                <Button block size="lg" disabled={!chosen.length} loading={adding} onClick={addAll}><Icon name="bag" className="h-4 w-4" />Add all to bag</Button>
                <p className="text-xs text-mist">Prices and stock are re-checked when you add to your bag and again at checkout.</p>
                {addResult && addResult.failed.length > 0 && (
                  <ul className="space-y-1 rounded-xl bg-clay-soft px-4 py-3 text-[13px] text-clay-dark" role="alert">
                    {addResult.failed.map((f) => <li key={f.name}><strong>{f.name}:</strong> {f.error}</li>)}
                  </ul>
                )}
                <p className="border-t border-line pt-4 text-xs text-mist">Follow each product’s own directions — see “How to use” on its product page.</p>
              </aside>
            </div>
          )}
        <Disclaimer />
      </Container>
    </div>
  );
}
