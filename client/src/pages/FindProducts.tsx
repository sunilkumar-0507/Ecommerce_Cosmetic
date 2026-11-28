import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { recApi } from '../api/store';
import type { Care, RecItem, RecResponse } from '../api/types';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { Button, Container, EmptyState, ErrorState, Eyebrow, Skeleton } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { ProductCard } from '../components/product/ProductCard';
import { EMPTY_ANSWERS, Questionnaire, toRequest, type Answers } from '../components/finder/Questionnaire';

export const Disclaimer = () => (
  <p className="mx-auto mt-10 max-w-2xl text-center text-xs leading-relaxed text-mist">
    Recommendations are matched from the product information in our catalogue. They are shopping guidance only — not a diagnosis or medical advice — and results vary from person to person. Patch test new products and consult a doctor about any skin or scalp condition.
  </p>
);

export function Reasons({ item }: { item: RecItem }) {
  return (
    <div className="mt-3 space-y-1.5">
      {item.note && <p className="rounded-lg bg-[#FBEFD5] px-2.5 py-1 text-[12px] font-semibold text-[#7A5410]">{item.note}</p>}
      <ul className="space-y-1" aria-label="Why we recommend it">
        {item.reasons.map((r) => <li key={r} className="flex gap-1.5 text-[13px] text-forest"><Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-moss" />{r}</li>)}
        {item.unmet.map((r) => <li key={r} className="flex gap-1.5 text-[13px] text-mist"><Icon name="minus" className="mt-0.5 h-3.5 w-3.5 shrink-0" />{r}</li>)}
      </ul>
    </div>
  );
}

function Results({ res, onEdit, onRestart }: { res: RecResponse; onEdit: () => void; onRestart: () => void }) {
  const [showOver, setShowOver] = useState(false);
  const total = res.matches.length + res.alternatives.length;
  return (
    <div className="animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow>Your matches</Eyebrow>
          <h2 className="font-serif text-3xl font-light text-forest sm:text-4xl">{res.matches.length ? `${res.matches.length} product${res.matches.length === 1 ? '' : 's'} picked for you` : 'Closest matches'}</h2>
          {res.message && <p className="mt-2 max-w-2xl text-[15px] text-mist">{res.message}</p>}
        </div>
        <div className="flex gap-2"><Button variant="secondary" size="sm" onClick={onEdit}><Icon name="edit" className="h-4 w-4" />Edit answers</Button><Button variant="ghost" size="sm" onClick={onRestart}>Start over</Button></div>
      </div>

      {res.matches.length > 0 && <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">{res.matches.map((m) => <ProductCard key={m.product.id} product={m.product}><Reasons item={m} /></ProductCard>)}</div>}

      {res.alternatives.length > 0 && (
        <section className="mt-14">
          <h3 className="font-serif text-2xl text-forest">{res.matches.length ? 'You might also consider' : 'Closest alternatives'}</h3>
          <p className="mt-1 text-sm text-mist">Within your budget, but they don’t meet every selection — see the notes on each.</p>
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">{res.alternatives.map((m) => <ProductCard key={m.product.id} product={m.product}><Reasons item={m} /></ProductCard>)}</div>
        </section>
      )}

      {res.over_budget.length > 0 && (
        <section className="mt-14 rounded-3xl border border-line p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="font-serif text-xl text-forest">{res.over_budget.length} match{res.over_budget.length === 1 ? '' : 'es'} above your budget</h3><p className="text-sm text-mist">These fit your answers but cost more than you set. We only show them if you ask.</p></div>
            <Button variant="secondary" size="sm" onClick={() => setShowOver((v) => !v)} aria-expanded={showOver}>{showOver ? 'Hide' : 'Show'} over-budget matches</Button>
          </div>
          {showOver && <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">{res.over_budget.map((m) => <ProductCard key={m.product.id} product={m.product}><Reasons item={m} /></ProductCard>)}</div>}
        </section>
      )}

      {total === 0 && res.over_budget.length === 0 && <div className="mt-8"><EmptyState icon="search" title="No matches yet" body={res.message || 'Try fewer preferences or a different budget.'} action={<Button onClick={onEdit}>Edit answers</Button>} /></div>}
    </div>
  );
}

export default function FindProducts() {
  const [sp] = useSearchParams();
  useSeo({ title: 'Find your products — Qirevane', description: 'Answer a few quick questions and we’ll match products from our range to your type, goals and budget.' });
  const options = useAsync(() => recApi.options(), []);
  const preset = sp.get('category') as Care | null;
  const [answers, setAnswers] = useState<Answers>({ ...EMPTY_ANSWERS, category: preset && ['skincare', 'haircare', 'bodycare'].includes(preset) ? preset : undefined });
  const [phase, setPhase] = useState<'quiz' | 'results'>('quiz');
  const [res, setRes] = useState<RecResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [quizKey, setQuizKey] = useState(0);

  const run = async (a: Answers) => {
    setAnswers(a); setPhase('results'); setLoading(true); setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try { setRes(await recApi.recommend({ ...toRequest(a), limit: 8 })); } catch (e) { setError(e as Error); } finally { setLoading(false); }
  };

  return (
    <div>
      <div className="bg-sage-wash">
        <Container className="py-12 text-center sm:py-16">
          <Eyebrow>Product finder</Eyebrow>
          <h1 className="font-serif text-4xl font-light text-forest sm:text-5xl">Find your products</h1>
          <p className="mx-auto mt-3 max-w-xl text-[15px] text-mist">A few quick questions — about a minute. We’ll match real products from our shelf and tell you why each one fits.</p>
        </Container>
      </div>
      <Container className="py-12 sm:py-16">
        {options.loading ? <div className="mx-auto max-w-2xl space-y-4"><Skeleton className="h-2" /><Skeleton className="h-12 w-3/4" /><Skeleton className="h-40" /></div>
          : options.error ? <ErrorState error={options.error} onRetry={options.reload} />
          : phase === 'quiz' ? <Questionnaire key={quizKey} options={options.data!} mode="finder" initial={answers} onComplete={run} startInReview={!!res} />
          : loading ? <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="aspect-[6/9] rounded-2xl" />)}</div>
          : error ? <ErrorState error={error} onRetry={() => run(answers)} />
          : res && <Results res={res} onEdit={() => { setQuizKey((k) => k + 1); setPhase('quiz'); }} onRestart={() => { setAnswers({ ...EMPTY_ANSWERS }); setQuizKey((k) => k + 1); setPhase('quiz'); }} />}
        <Disclaimer />
      </Container>
    </div>
  );
}
