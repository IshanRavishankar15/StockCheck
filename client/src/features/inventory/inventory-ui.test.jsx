import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MovementsPage, ProductsPage } from '../../pages/workspace-pages.jsx';
import { productSchema } from './schemas.js';

function jsonResponse(data) {
  return { ok: true, status: 200, json: async () => ({ data }) };
}

function setup(fetchMock, Page = ProductsPage) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.stubGlobal('fetch', fetchMock);
  return render(<QueryClientProvider client={queryClient}><MemoryRouter><Page /></MemoryRouter></QueryClientProvider>);
}

afterEach(() => vi.unstubAllGlobals());

describe('product catalog interface', () => {
  it('requires numeric product inputs while accepting explicit zero values', () => {
    const blank = productSchema.safeParse({ name: 'Item', sku: 'ITEM-1', unit: 'each', costPrice: '', reorderThreshold: '', targetStock: '0' });
    const zeroCost = productSchema.safeParse({ name: 'Item', sku: 'ITEM-1', unit: 'each', costPrice: '0', reorderThreshold: '0', targetStock: '0' });

    expect(blank.success).toBe(false);
    expect(zeroCost.success).toBe(true);
  });

  it('loads real catalog data and applies stock filters through the API query', async () => {
    const product = { _id: 'product-1', name: 'Green tea', sku: 'TEA-1', categoryId: { name: 'Tea' }, currentStock: 2, reorderThreshold: 5, costPrice: 3.5, unit: 'box', status: 'active' };
    const fetchMock = vi.fn(async (path) => {
      if (String(path).startsWith('/api/v1/products?')) return jsonResponse({ products: [product], pagination: { page: 1, limit: 10, total: 1, pages: 1 } });
      if (String(path).startsWith('/api/v1/categories?')) return jsonResponse({ categories: [] });
      throw new Error(`Unexpected request: ${path}`);
    });
    setup(fetchMock);

    expect(await screen.findByRole('link', { name: 'Green tea' })).toBeInTheDocument();
    expect(screen.getByText('2 box')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Stock status'), { target: { value: 'low' } });

    await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => String(path).includes('stockStatus=low'))).toBe(true));
    expect(screen.getByText('Low stock')).toBeInTheDocument();
  });

  it('paginates movement history through the per-product ledger API', async () => {
    const product = { _id: 'product-1', name: 'Green tea', sku: 'TEA-1', status: 'active' };
    const fetchMock = vi.fn(async (path) => {
      if (String(path).startsWith('/api/v1/products?')) return jsonResponse({ products: [product], pagination: { page: 1, limit: 100, total: 1, pages: 1 } });
      if (String(path).startsWith('/api/v1/products/product-1/movements')) {
        const page = Number(new URL(String(path), 'http://localhost').searchParams.get('page'));
        return jsonResponse({ movements: [{ _id: `movement-${page}`, productNameSnapshot: 'Green tea', skuSnapshot: 'TEA-1', type: 'receive', quantity: 3, previousStock: page * 3 - 3, resultingStock: page * 3, note: '', createdAt: '2026-12-01T12:00:00.000Z' }], pagination: { page, limit: 20, total: 21, pages: 2 } });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    setup(fetchMock, MovementsPage);

    await screen.findByRole('option', { name: 'Green tea · TEA-1' });
    fireEvent.change(screen.getByLabelText('Movement product'), { target: { value: 'product-1' } });
    expect(await screen.findByText('receive')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next movement page' }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => String(path).includes('movements?page=2'))).toBe(true));
  });

  it('closes the product dialog with Escape and restores keyboard focus', async () => {
    const product = { _id: 'product-1', name: 'Green tea', sku: 'TEA-1', categoryId: null, currentStock: 0, reorderThreshold: 2, targetStock: 10, costPrice: 3.5, unit: 'box', status: 'active' };
    const fetchMock = vi.fn(async (path) => {
      if (String(path).startsWith('/api/v1/products?')) return jsonResponse({ products: [product], pagination: { page: 1, limit: 10, total: 1, pages: 1 } });
      if (String(path).startsWith('/api/v1/categories?')) return jsonResponse({ categories: [] });
      throw new Error(`Unexpected request: ${path}`);
    });
    setup(fetchMock);

    const editButton = await screen.findByRole('button', { name: 'Edit' });
    editButton.focus();
    fireEvent.click(editButton);
    const dialog = await screen.findByRole('dialog', { name: 'Edit Green tea' });
    expect(dialog).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(document.activeElement).toBe(editButton);
  });
});
