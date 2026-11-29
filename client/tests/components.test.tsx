import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { Product, RecOptions } from '../src/api/types';
import { Questionnaire } from '../src/components/finder/Questionnaire';

const add = vi.fn().mockResolvedValue(true);
vi.mock('../src/context/CartContext', () => ({ useCart: () => ({ add }) }));
const { ProductCard } = await import('../src/components/product/ProductCard');

const product = (o: Partial<Product> = {}): Product => ({
  id: 1, name: 'Rainleaf Hydration Serum', slug: 'rainleaf-hydration-serum', sku: 'QV-RHS', short_description: 'A watery serum.', care_category: 'skincare', tagline: 'Hydration in every drop.', badge: null, is_combo: false,
  category: { id: 3, name: 'Serums', slug: 'serums' }, price: 74900, compare_at: null, discount_percent: null, price_from: false, in_stock: true,
  stock_status: 'in_stock', max_qty: 10, size_label: '30 ml', image: { url: '/a.svg', alt: 'Serum bottle' }, images: [{ url: '/a.svg', alt: 'Serum bottle' }],
  has_variants: false, variants: [], attributes: { skin_type: [], hair_type: [], benefit: [], preference: [] },
  flags: { featured: false, bestseller: true, new_arrival: false }, rating_avg: null, rating_count: 0, routine_step: null, routine_time: null, ...o,
});
const renderCard = (p: Product) => render(<MemoryRouter><ProductCard product={p} /></MemoryRouter>);

describe('ProductCard', () => {
  it('renders data from the API and links to the dynamic product route', () => {
    renderCard(product());
    expect(screen.getByRole('heading', { name: 'Rainleaf Hydration Serum – 30 ml' })).toBeInTheDocument();
    expect(screen.getByText('Hydration in every drop.')).toBeInTheDocument();
    expect(screen.getByText('₹749')).toBeInTheDocument();
    expect(screen.getByText('BEST SELLER')).toBeInTheDocument();
    expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', '/products/rainleaf-hydration-serum');
  });

  it('shows sale pricing computed from compare-at and quick-adds simple products', async () => {
    renderCard(product({ price: 49900, compare_at: 59900, discount_percent: 17 }));
    expect(screen.getByText('₹599')).toBeInTheDocument();
    // Discount appears once, next to the struck-through MRP.
    expect(screen.getAllByText('17% off')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: /add rainleaf.*to cart/i }));
    expect(add).toHaveBeenCalledWith(1, 1, null);
  });

  it('asks for a size instead of quick-adding variant products, and disables sold-out items', () => {
    const { unmount } = renderCard(product({ has_variants: true, price_from: true }));
    expect(screen.getByRole('link', { name: 'Choose size' })).toBeInTheDocument();
    expect(screen.getByText('From')).toBeInTheDocument();
    unmount();
    renderCard(product({ in_stock: false, stock_status: 'out_of_stock' }));
    expect(screen.getByRole('button', { name: 'Sold out' })).toBeDisabled();
  });

  it('does not show ratings when there are no approved reviews', () => {
    renderCard(product());
    expect(screen.queryByLabelText(/rated/i)).not.toBeInTheDocument();
  });
});

const options: RecOptions = {
  skincare: {
    product_count: 10, price: { min: 44900, max: 129900 },
    skin_type: [{ value: 'all', label: 'All skin types' }, { value: 'oily', label: 'Oily' }, { value: 'dry', label: 'Dry' }],
    hair_type: [], benefit: [{ value: 'hydration', label: 'Hydration' }, { value: 'brightening', label: 'Brightening' }],
    preference: [{ value: 'vegan', label: 'Vegan' }],
  },
};

describe('Questionnaire', () => {
  it('supports skip, back, edit and restart, and submits the answers', async () => {
    const onComplete = vi.fn();
    const u = userEvent.setup();
    render(<Questionnaire options={options} mode="routine" initial={{ benefits: [], preferences: [], complexity: 'simple' }} onComplete={onComplete} />);

    expect(screen.getByText('Question 1 of 6')).toBeInTheDocument();
    // Only categories that have products are offered; "Continue" needs a choice.
    expect(screen.queryByText('Haircare')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /continue/i })).toBeDisabled();
    await u.click(screen.getByRole('radio', { name: /skincare/i }));
    await u.click(screen.getByRole('button', { name: /continue/i }));

    // Skin type: the universal "all" tag is not offered as a choice.
    expect(screen.queryByRole('radio', { name: 'All skin types' })).not.toBeInTheDocument();
    await u.click(screen.getByRole('radio', { name: 'Oily' }));
    await u.click(screen.getByRole('button', { name: /continue/i }));

    await u.click(screen.getByRole('checkbox', { name: 'Hydration' }));
    await u.click(screen.getByRole('button', { name: /back/i }));
    expect(screen.getByRole('radio', { name: 'Oily' })).toHaveAttribute('aria-checked', 'true');
    await u.click(screen.getByRole('button', { name: /continue/i }));
    await u.click(screen.getByRole('button', { name: /continue/i })); // benefits kept
    await u.click(screen.getByRole('button', { name: /skip/i })); // preferences
    await u.click(screen.getByRole('radio', { name: 'Up to ₹1,000' }));
    await u.click(screen.getByRole('button', { name: /continue/i }));
    await u.click(screen.getByRole('radio', { name: /complete/i }));
    await u.click(screen.getByRole('button', { name: /continue/i }));

    expect(screen.getByText('Review your answers')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Edit Budget' }));
    await u.click(screen.getByRole('radio', { name: 'No limit' }));
    await u.click(screen.getByRole('button', { name: /continue/i }));
    await u.click(screen.getByRole('button', { name: /continue/i }));
    await u.click(screen.getByRole('button', { name: /build my routine/i }));
    expect(onComplete).toHaveBeenCalledWith({ category: 'skincare', type: 'oily', benefits: ['hydration'], preferences: [], budget: null, complexity: 'complete' });

    await u.click(screen.getByRole('button', { name: /start over/i }));
    expect(screen.getByText('Question 1 of 6')).toBeInTheDocument();
  });
});
