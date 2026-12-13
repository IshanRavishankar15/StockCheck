import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Activity, Archive, ArrowDownToLine, ArrowLeft, ArrowUpFromLine, Boxes, ChevronLeft, ChevronRight, CircleAlert, Download, Layers3, Package, Plus, Search, TrendingUp } from 'lucide-react';
import { CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../features/auth/auth-context.jsx';
import { inventoryApi } from '../api/inventory-api.js';
import { categorySchema, movementSchema, productSchema } from '../features/inventory/schemas.js';

const money = (value) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(value ?? 0);
const dateTime = (value) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const shortDate = (value) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(`${value}T00:00:00Z`));

function PageHeading({ eyebrow, title, description, action }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

function Notice({ error, onRetry }) {
  if (!error) return null;
  return <div className="notice-error" role="alert"><CircleAlert size={17} /><span>{error.message || 'Something went wrong.'}</span>{onRetry && <button className="text-button" onClick={onRetry}>Try again</button>}</div>;
}

function LoadingBlock({ label = 'Loading inventory…' }) { return <div className="data-state"><span className="loading-spinner" /><span>{label}</span></div>; }
function EmptyBlock({ title, children }) { return <div className="data-state empty-state"><Package size={22} /><strong>{title}</strong><span>{children}</span></div>; }
function Panel({ title, aside, children, className = '' }) { return <section className={`data-panel ${className}`}><div className="panel-heading"><h2>{title}</h2>{aside}</div>{children}</section>; }

function Metric({ label, value, note, icon: Icon, tone = 'green' }) {
  return <article className="metric-card"><span className={`metric-icon ${tone}`}><Icon size={18} /></span><p>{label}</p><strong>{value}</strong><small>{note}</small></article>;
}

function useInventoryMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });
}

export function DashboardPage() {
  const { user } = useAuth();
  const [days, setDays] = useState(30);
  const query = useQuery({ queryKey: ['dashboard', days], queryFn: ({ signal }) => inventoryApi.dashboard(days, { signal }) });
  const data = query.data;
  const summary = data?.summary;
  return <div className="inventory-page">
    <PageHeading eyebrow="Overview" title={`Good to see you, ${user?.name?.split(' ')[0] || 'there'}.`} description="A current view of your inventory, based on recorded products and movements." action={<Link className="button button-primary" to="/products/new"><Plus size={16} /> Add product</Link>} />
    <Notice error={query.error} onRetry={() => query.refetch()} />
    {query.isLoading ? <LoadingBlock label="Loading your inventory summary…" /> : data && <>
      <div className="metrics-grid">
        <Metric label="Active products" value={summary.totalActiveProducts} note="In your catalog" icon={Package} />
        <Metric label="Units on hand" value={summary.totalUnitsInStock.toLocaleString()} note="Across active products" icon={Boxes} tone="blue" />
        <Metric label="Needs attention" value={summary.lowStockProducts + summary.outOfStockProducts} note={`${summary.lowStockProducts} low · ${summary.outOfStockProducts} out of stock`} icon={CircleAlert} tone="amber" />
        <Metric label="Inventory value" value={money(summary.inventoryValuation)} note="Current units × cost price" icon={TrendingUp} tone="violet" />
      </div>
      <div className="dashboard-grid">
        <Panel title="Stock movement" className="trend-panel" aside={<select aria-label="Movement trend range" className="compact-select" value={days} onChange={(event) => setDays(Number(event.target.value))}><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option></select>}>
          {data.movementTrend.items.every((item) => item.movementCount === 0) ? <EmptyBlock title="No movements in this range">Record a stock movement to see the trend.</EmptyBlock> : <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.movementTrend.items} margin={{ top: 10, right: 14, left: -18, bottom: 0 }}><CartesianGrid stroke="#edf1ee" vertical={false} /><XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={28} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} /><Tooltip labelFormatter={(value) => shortDate(value)} /><Line type="monotone" dataKey="receivedUnits" name="Received" stroke="#34835c" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="issuedUnits" name="Issued" stroke="#d58a48" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>}
        </Panel>
        <Panel title="Inventory by category">
          {data.categoryDistribution.length === 0 ? <EmptyBlock title="No products yet">Add products to see category distribution.</EmptyBlock> : <>
            <div className="category-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.categoryDistribution} dataKey="inventoryValue" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={2} fill="#34835c">{data.categoryDistribution.map((item, index) => <Cell key={item.categoryId || 'uncategorized'} fill={['#34835c', '#5c9a78', '#9abca6', '#d4a565', '#748ca8'][index % 5]} />)}</Pie><Tooltip formatter={(value) => money(value)} /></PieChart></ResponsiveContainer></div>
            <div className="category-legend">{data.categoryDistribution.slice(0, 5).map((item, index) => <div key={item.categoryId || 'uncategorized'}><span style={{ background: ['#34835c', '#5c9a78', '#9abca6', '#d4a565', '#748ca8'][index % 5] }} /><span>{item.name}</span><strong>{money(item.inventoryValue)}</strong></div>)}</div>
          </>}
        </Panel>
      </div>
      <div className="dashboard-grid lower-grid">
        <Panel title="Reorder recommendations" aside={<Link className="text-link" to="/products?stockStatus=low">View low stock</Link>}>
          {data.reorderRecommendations.items.length === 0 ? <EmptyBlock title="Stock levels look good">No active products currently meet their reorder threshold.</EmptyBlock> : <div className="table-scroll"><table><thead><tr><th>Product</th><th>On hand</th><th>Target</th><th>Suggested order</th></tr></thead><tbody>{data.reorderRecommendations.items.map((item) => <tr key={item._id}><td><Link className="table-primary" to={`/products/${item._id}`}>{item.name}</Link><small>{item.sku}</small></td><td>{item.currentStock}</td><td>{item.targetStock}</td><td><strong>{item.recommendedQuantity} units</strong></td></tr>)}</tbody></table></div>}
        </Panel>
        <Panel title="Recent activity" aside={<Link className="text-link" to="/movements">Browse products</Link>}>
          {data.recentMovements.length === 0 ? <EmptyBlock title="No activity yet">Your stock ledger will appear here after the first movement.</EmptyBlock> : <div className="activity-list">{data.recentMovements.slice(0, 6).map((item) => <Link className="activity-row" key={item._id} to={`/products/${item.productId}`}><span className={`movement-symbol ${item.type}`}>{item.type === 'receive' ? <ArrowDownToLine size={15} /> : item.type === 'issue' ? <ArrowUpFromLine size={15} /> : <Activity size={15} />}</span><span className="activity-info"><strong>{item.productNameSnapshot}</strong><small>{item.type} · {dateTime(item.createdAt)}</small></span><strong className={item.type === 'issue' ? 'delta-negative' : 'delta-positive'}>{item.quantity > 0 && item.type !== 'issue' ? '+' : ''}{item.type === 'issue' ? -item.quantity : item.quantity}</strong></Link>)}</div>}
        </Panel>
      </div>
      {data.fastMovingProducts.items.length > 0 && <Panel title={`Frequently issued · last ${days} days`}><div className="fast-moving-grid">{data.fastMovingProducts.items.map((item) => <Link key={item._id} to={`/products/${item._id}`} className="fast-moving-card"><span>{item.name}</span><strong>{item.unitsIssued} {item.unit}</strong><small>{item.issueCount} recorded issues</small></Link>)}</div></Panel>}
    </>}
  </div>;
}

function useProducts(params = {}) {
  return useQuery({ queryKey: ['inventory', 'products', params], queryFn: ({ signal }) => inventoryApi.products(params, { signal }) });
}

function ProductForm({ product, onClose }) {
  const navigate = useNavigate();
  const categories = useQuery({ queryKey: ['categories', { status: 'active', limit: 100 }], queryFn: ({ signal }) => inventoryApi.categories({ status: 'active', limit: 100 }, { signal }) });
  const mutation = useInventoryMutation((values) => product ? inventoryApi.updateProduct(product._id, values) : inventoryApi.createProduct(values));
  const form = useForm({ resolver: zodResolver(productSchema), defaultValues: product ? {
    name: product.name, sku: product.sku, description: product.description || '', categoryId: product.categoryId?._id || product.categoryId || '', supplier: product.supplier || '', unit: product.unit, costPrice: product.costPrice, reorderThreshold: product.reorderThreshold, targetStock: product.targetStock,
  } : { name: '', sku: '', description: '', categoryId: '', supplier: '', unit: 'unit', costPrice: 0, reorderThreshold: 5, targetStock: 20 } });
  const submit = form.handleSubmit(async (values) => {
    const payload = { ...values, categoryId: values.categoryId || null };
    try { const result = await mutation.mutateAsync(payload); onClose?.(); navigate(product ? `/products/${product._id}` : `/products/${result.product._id}`); }
    catch (error) { if (error.code === 'DUPLICATE_RESOURCE') form.setError('sku', { message: 'This SKU is already used in your inventory.' }); }
  });
  return <form className="inventory-form" onSubmit={submit} noValidate>
    <Notice error={mutation.error} />
    <div className="form-grid">
      <Field form={form} name="name" label="Product name" />
      <Field form={form} name="sku" label="SKU" />
      <Field form={form} name="unit" label="Unit of measure" placeholder="unit, box, kg…" />
      <label className="form-field"><span>Category</span><select className="text-input" {...form.register('categoryId')}><option value="">Uncategorized</option>{(categories.data?.categories || []).map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}</select></label>
      <Field form={form} name="supplier" label="Supplier" />
      <Field form={form} name="costPrice" label="Cost per unit" type="number" min="0" step="0.01" />
      <Field form={form} name="reorderThreshold" label="Reorder threshold" type="number" min="0" step="1" />
      <Field form={form} name="targetStock" label="Target stock level" type="number" min="0" step="1" />
      <label className="form-field form-span"><span>Description</span><textarea className="text-input text-area" {...form.register('description')} rows="3" /></label>
    </div>
    {product && <p className="form-hint">On-hand stock is managed only through recorded stock movements.</p>}
    <div className="form-actions">{onClose && <button className="button button-secondary" type="button" onClick={onClose}>Cancel</button>}<button className="button button-primary" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : product ? 'Save changes' : 'Create product'}</button></div>
  </form>;
}

function Field({ form, name, label, ...props }) {
  const error = form.formState.errors[name];
  return <label className="form-field"><span>{label}</span><input className={`text-input${error ? ' has-error' : ''}`} aria-invalid={Boolean(error)} {...props} {...form.register(name)} /><small className="field-error">{error?.message || ''}</small></label>;
}

function Pager({ pagination, page, setPage }) {
  if (!pagination || pagination.pages <= 1) return null;
  return <div className="pager"><span>{pagination.total} products · page {page} of {pagination.pages}</span><div><button className="icon-button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={17} /></button><button className="icon-button" aria-label="Next page" disabled={page >= pagination.pages} onClick={() => setPage(page + 1)}><ChevronRight size={17} /></button></div></div>;
}

export function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');
  const [status, setStatus] = useState('active');
  const [stockStatus, setStockStatus] = useState(searchParams.get('stockStatus') || '');
  const [categoryId, setCategoryId] = useState('');
  const [editing, setEditing] = useState(null);
  const categories = useQuery({ queryKey: ['categories', { status: 'active', limit: 100 }], queryFn: ({ signal }) => inventoryApi.categories({ status: 'active', limit: 100 }, { signal }) });
  const params = useMemo(() => ({ search, page, limit: 10, sortBy, sortOrder, status, stockStatus, categoryId }), [search, page, sortBy, sortOrder, status, stockStatus, categoryId]);
  const query = useProducts(params);
  const archive = useInventoryMutation((id) => inventoryApi.archiveProduct(id));
  const exportCsv = () => downloadCsv('stockcheck-products.csv', ['Name', 'SKU', 'Category', 'Stock', 'Unit', 'Cost price', 'Status'], (query.data?.products || []).map((p) => [p.name, p.sku, p.categoryId?.name || '', p.currentStock, p.unit, p.costPrice, p.status]));
  return <div className="inventory-page">
    <PageHeading eyebrow="Catalog" title="Products" description="Manage product details and monitor stock levels across your inventory." action={<Link className="button button-primary" to="/products/new"><Plus size={16} /> Add product</Link>} />
    <Notice error={query.error || archive.error} onRetry={() => query.refetch()} />
    <Panel title="Product catalog" aside={<button className="button button-secondary button-small" onClick={exportCsv} disabled={!query.data?.products?.length}><Download size={15} /> Export CSV</button>}>
      <div className="filters-row">
        <label className="search-box"><Search size={16} /><input aria-label="Search products" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name, SKU, supplier" /></label>
        <select aria-label="Product status" className="filter-select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="active">Active products</option><option value="archived">Archived products</option><option value="all">All products</option></select>
        <select aria-label="Stock status" className="filter-select" value={stockStatus} onChange={(e) => { setStockStatus(e.target.value); setPage(1); }}><option value="">All stock levels</option><option value="low">Low stock</option><option value="out">Out of stock</option><option value="in_stock">Healthy stock</option></select>
        <select aria-label="Category filter" className="filter-select" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}><option value="">All categories</option>{(categories.data?.categories || []).map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select>
        <select aria-label="Sort products" className="filter-select" value={`${sortBy}:${sortOrder}`} onChange={(e) => { const [field, direction] = e.target.value.split(':'); setSortBy(field); setSortOrder(direction); }}><option value="name:asc">Name A–Z</option><option value="name:desc">Name Z–A</option><option value="currentStock:asc">Stock low–high</option><option value="currentStock:desc">Stock high–low</option><option value="costPrice:desc">Cost high–low</option><option value="createdAt:desc">Newest first</option></select>
      </div>
      {query.isLoading ? <LoadingBlock /> : query.data?.products.length ? <div className="table-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>On hand</th><th>Unit cost</th><th>Status</th><th>Actions</th></tr></thead><tbody>{query.data.products.map((product) => <tr key={product._id}><td><Link className="table-primary" to={`/products/${product._id}`}>{product.name}</Link><small>{product.sku}</small></td><td>{product.categoryId?.name || 'Uncategorized'}</td><td><StockBadge product={product} /></td><td>{money(product.costPrice)}</td><td><span className={`status-pill ${product.status}`}>{product.status}</span></td><td><div className="row-actions"><Link className="text-link" to={`/products/${product._id}`}>Details</Link>{product.status === 'active' && <button className="text-button" onClick={() => setEditing(product)}>Edit</button>}{product.status === 'active' && <button className="text-button danger-text" onClick={() => { if (window.confirm(`Archive ${product.name}? It stays in historical stock movements.`)) archive.mutate(product._id); }} aria-label={`Archive ${product.name}`}><Archive size={14} /></button>}</div></td></tr>)}</tbody></table></div> : <EmptyBlock title="No matching products">Try changing your filters or add a product to get started.</EmptyBlock>}
      <Pager pagination={query.data?.pagination} page={page} setPage={setPage} />
    </Panel>
    {editing && <Modal title={`Edit ${editing.name}`} onClose={() => setEditing(null)}><ProductForm product={editing} onClose={() => setEditing(null)} /></Modal>}
  </div>;
}

function StockBadge({ product }) {
  const state = product.currentStock === 0 ? 'out' : product.currentStock <= product.reorderThreshold ? 'low' : 'healthy';
  return <span className={`stock-badge ${state}`}>{product.currentStock} {product.unit}{state !== 'healthy' && <small>{state === 'out' ? 'Out of stock' : 'Low stock'}</small>}</span>;
}

export function ProductCreatePage() { return <div className="inventory-page"><PageHeading eyebrow="Catalog" title="Add product" description="Create a product record. New products start at zero stock; receive stock from its ledger." action={<Link to="/products" className="button button-secondary"><ArrowLeft size={15} /> Back to products</Link>} /><Panel title="Product details"><ProductForm /></Panel></div>; }

function MovementForm({ product, type, onClose }) {
  const mutation = useInventoryMutation((body) => inventoryApi.recordMovement(product._id, body));
  const title = type === 'receive' ? 'Receive stock' : type === 'issue' ? 'Issue stock' : 'Adjust stock';
  const form = useForm({ resolver: zodResolver(movementSchema), defaultValues: { type, quantity: type === 'adjustment' ? 1 : '', note: '' } });
  const error = form.formState.errors.quantity;
  const submit = form.handleSubmit(async (body) => {
    try { await mutation.mutateAsync(body); onClose(); } catch { /* The alert below presents the API error. */ }
  });
  return <form className="inventory-form" onSubmit={submit} noValidate><p className="form-hint">Current stock: <strong>{product.currentStock} {product.unit}</strong>{type === 'adjustment' && ' · enter a signed change (for example, −2 or +5).'}</p><label className="form-field"><span>{type === 'adjustment' ? 'Stock change' : 'Quantity'}</span><input className={`text-input${error ? ' has-error' : ''}`} type="number" step="1" {...form.register('quantity')} aria-invalid={Boolean(error)} /><small className="field-error">{error?.message || ''}</small></label><label className="form-field"><span>Note or reason</span><textarea className="text-input text-area" rows="3" maxLength="500" placeholder="Optional context for this stock movement" {...form.register('note')} /></label><Notice error={mutation.error} /><div className="form-actions"><button className="button button-secondary" type="button" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={mutation.isPending}>{mutation.isPending ? 'Recording…' : title}</button></div></form>;
}

function Modal({ title, children, onClose }) {
  const dialogRef = useRef(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    const previouslyFocused = document.activeElement;
    const getFocusable = () => [...dialog.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')]
      .filter((element) => !element.hidden);
    getFocusable()[0]?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
      } else if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault();
        focusable.at(-1).focus();
      } else if (!event.shiftKey && document.activeElement === focusable.at(-1)) {
        event.preventDefault();
        focusable[0].focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) previouslyFocused.focus();
    };
  }, [onClose]);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section ref={dialogRef} className="modal-card" role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><h2 id="modal-title">{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close dialog">×</button></div>{children}</section></div>;
}

function MovementsTable({ productId, from, to }) {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [from, to, productId]);
  const params = { page, limit: 20, ...(from ? { from: new Date(`${from}T00:00:00`).toISOString() } : {}), ...(to ? { to: new Date(`${to}T23:59:59.999`).toISOString() } : {}) };
  const query = useQuery({ queryKey: ['inventory', 'movements', productId, from, to, page], queryFn: ({ signal }) => inventoryApi.movements(productId, params, { signal }), enabled: Boolean(productId) });
  if (query.isLoading) return <LoadingBlock label="Loading stock history…" />;
  if (query.error) return <Notice error={query.error} onRetry={() => query.refetch()} />;
  if (!query.data?.movements.length) return <EmptyBlock title="No movements found">This product has no movement records for this date range.</EmptyBlock>;
  return <><div className="movement-export"><button className="text-button" onClick={() => downloadCsv('stockcheck-movements.csv', ['Date', 'Product', 'SKU', 'Type', 'Quantity', 'Previous stock', 'Resulting stock', 'Note'], query.data.movements.map((item) => [item.createdAt, item.productNameSnapshot, item.skuSnapshot, item.type, item.quantity, item.previousStock, item.resultingStock, item.note]))}><Download size={14} /> Export current page</button><span>{query.data.pagination.total} records · page {page} of {Math.max(1, query.data.pagination.pages)}</span></div><div className="table-scroll"><table><thead><tr><th>Date</th><th>Product</th><th>Type</th><th>Change</th><th>Previous</th><th>Result</th><th>Note</th></tr></thead><tbody>{query.data.movements.map((item) => <tr key={item._id}><td>{dateTime(item.createdAt)}</td><td><strong>{item.productNameSnapshot}</strong><small>{item.skuSnapshot}</small></td><td><span className={`movement-type ${item.type}`}>{item.type}</span></td><td className={item.type === 'issue' || item.quantity < 0 ? 'delta-negative' : 'delta-positive'}>{item.type === 'issue' ? `−${item.quantity}` : item.quantity > 0 ? `+${item.quantity}` : item.quantity}</td><td>{item.previousStock}</td><td><strong>{item.resultingStock}</strong></td><td className="note-cell">{item.note || '—'}</td></tr>)}</tbody></table></div>{query.data.pagination.pages > 1 && <div className="pager"><span>{query.data.pagination.total} ledger records</span><div><button className="icon-button" aria-label="Previous movement page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={17} /></button><button className="icon-button" aria-label="Next movement page" disabled={page >= query.data.pagination.pages} onClick={() => setPage(page + 1)}><ChevronRight size={17} /></button></div></div>}</>;
}

export function ProductDetailPage() {
  const { id } = useParams();
  const [movementType, setMovementType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [edit, setEdit] = useState(false);
  const productQuery = useQuery({ queryKey: ['inventory', 'product', id], queryFn: ({ signal }) => inventoryApi.product(id, { signal }) });
  const product = productQuery.data?.product;
  const archive = useInventoryMutation(() => inventoryApi.archiveProduct(id));
  if (productQuery.isLoading) return <LoadingBlock label="Loading product…" />;
  if (productQuery.error) return <div className="inventory-page"><Notice error={productQuery.error} /><Link className="button button-secondary" to="/products">Back to products</Link></div>;
  return <div className="inventory-page">
    <PageHeading eyebrow="Product details" title={product.name} description={`${product.sku} · ${product.categoryId?.name || 'Uncategorized'} · ${product.status}`} action={<div className="heading-actions"><Link to="/products" className="button button-secondary"><ArrowLeft size={15} /> Products</Link>{product.status === 'active' && <><button className="button button-secondary" onClick={() => setEdit(true)}>Edit product</button><button className="button button-primary" onClick={() => setMovementType('receive')}><ArrowDownToLine size={15} /> Receive</button></>}</div>} />
    <Notice error={archive.error} />
    <div className="product-detail-grid"><Metric label="Current stock" value={`${product.currentStock} ${product.unit}`} note={`Reorder threshold: ${product.reorderThreshold}`} icon={Boxes} tone={product.currentStock <= product.reorderThreshold ? 'amber' : 'green'} /><Metric label="Target level" value={`${product.targetStock} ${product.unit}`} note={product.currentStock < product.targetStock ? `${product.targetStock - product.currentStock} to target` : 'At or above target'} icon={TrendingUp} tone="blue" /><Metric label="Unit cost" value={money(product.costPrice)} note={`On-hand valuation: ${money(product.costPrice * product.currentStock)}`} icon={Package} tone="violet" /></div>
    <Panel title="Product information" aside={<span className={`status-pill ${product.status}`}>{product.status}</span>}><dl className="product-facts"><div><dt>Supplier</dt><dd>{product.supplier || 'Not specified'}</dd></div><div><dt>Unit</dt><dd>{product.unit}</dd></div><div><dt>Created</dt><dd>{dateTime(product.createdAt)}</dd></div><div><dt>Last updated</dt><dd>{dateTime(product.updatedAt)}</dd></div><div className="fact-wide"><dt>Description</dt><dd>{product.description || 'No description provided.'}</dd></div></dl></Panel>
    <Panel title="Stock movement history" aside={<div className="movement-filters"><label>From <input aria-label="Movement from date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label>To <input aria-label="Movement to date" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>}>
      <div className="movement-toolbar">{product.status === 'active' ? <div className="heading-actions"><button className="button button-secondary button-small" onClick={() => setMovementType('issue')}><ArrowUpFromLine size={15} /> Issue</button><button className="button button-secondary button-small" onClick={() => setMovementType('adjustment')}><Activity size={15} /> Adjust</button></div> : <span className="form-hint">Archived products are read-only. Historical movements are retained.</span>}</div>
      <MovementsTable productId={id} from={from} to={to} />
    </Panel>
    {edit && <Modal title={`Edit ${product.name}`} onClose={() => setEdit(false)}><ProductForm product={product} onClose={() => setEdit(false)} /></Modal>}
    {movementType && <Modal title={`${movementType === 'receive' ? 'Receive stock' : movementType === 'issue' ? 'Issue stock' : 'Adjust stock'} · ${product.name}`} onClose={() => setMovementType('')}><MovementForm product={product} type={movementType} onClose={() => setMovementType('')} /></Modal>}
    {product.status === 'active' && <button className="text-button danger-text archive-detail" onClick={() => { if (window.confirm(`Archive ${product.name}? Historical movements remain available.`)) archive.mutate(id); }}><Archive size={15} /> Archive product</button>}
  </div>;
}

export function CategoriesPage() {
  const [editing, setEditing] = useState(null);
  const query = useQuery({ queryKey: ['categories', { status: 'all', limit: 100 }], queryFn: ({ signal }) => inventoryApi.categories({ status: 'all', limit: 100 }, { signal }) });
  const archive = useInventoryMutation((id) => inventoryApi.archiveCategory(id));
  return <div className="inventory-page"><PageHeading eyebrow="Organization" title="Categories" description="Group products so stock and inventory value are easier to review." action={<button className="button button-primary" onClick={() => setEditing({})}><Plus size={16} /> Add category</button>} /><Notice error={query.error || archive.error} onRetry={() => query.refetch()} /><Panel title="Your categories">{query.isLoading ? <LoadingBlock /> : query.data?.categories.length ? <div className="category-list">{query.data.categories.map((category) => <div className="category-row" key={category._id}><span className="category-row-icon"><Layers3 size={17} /></span><span className="category-row-info"><strong>{category.name}</strong><small>{category.description || 'No description'} · {category.status}</small></span><span className={`status-pill ${category.status}`}>{category.status}</span>{category.status === 'active' && <><button className="text-button" onClick={() => setEditing(category)}>Edit</button><button className="text-button danger-text" onClick={() => { if (window.confirm(`Archive category ${category.name}? Products remain in the catalog.`)) archive.mutate(category._id); }}>Archive</button></>}</div>)}</div> : <EmptyBlock title="No categories yet">Add a category and assign it when creating or editing products.</EmptyBlock>}</Panel>{editing && <CategoryModal category={editing._id ? editing : null} onClose={() => setEditing(null)} />}</div>;
}

function CategoryModal({ category, onClose }) {
  const mutation = useInventoryMutation((values) => category ? inventoryApi.updateCategory(category._id, values) : inventoryApi.createCategory(values));
  const form = useForm({ resolver: zodResolver(categorySchema), defaultValues: { name: category?.name || '', description: category?.description || '' } });
  const submit = form.handleSubmit(async (values) => { try { await mutation.mutateAsync(values); onClose(); } catch (error) { if (error.code === 'DUPLICATE_RESOURCE') form.setError('name', { message: 'This category name already exists.' }); } });
  return <Modal title={category ? 'Edit category' : 'Add category'} onClose={onClose}><form className="inventory-form" onSubmit={submit} noValidate><Field form={form} name="name" label="Category name" /><label className="form-field"><span>Description</span><textarea className="text-input text-area" rows="3" {...form.register('description')} /></label><Notice error={mutation.error} /><div className="form-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={mutation.isPending}>{category ? 'Save category' : 'Create category'}</button></div></form></Modal>;
}

export function MovementsPage() {
  const [productId, setProductId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const products = useProducts({ status: 'all', page: 1, limit: 100, sortBy: 'name', sortOrder: 'asc' });
  const selected = products.data?.products.find((product) => product._id === productId);
  return <div className="inventory-page"><PageHeading eyebrow="Inventory ledger" title="Stock movements" description="Review the immutable movement history for a product, including archived products." /><Panel title="Movement history" aside={<div className="movement-filters"><label>Product <select aria-label="Movement product" value={productId} onChange={(e) => setProductId(e.target.value)}><option value="">Choose a product</option>{(products.data?.products || []).map((product) => <option key={product._id} value={product._id}>{product.name} · {product.sku}</option>)}</select></label><label>From <input aria-label="Movement from date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label>To <input aria-label="Movement to date" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>}>{products.isLoading ? <LoadingBlock /> : products.error ? <Notice error={products.error} onRetry={() => products.refetch()} /> : !productId ? <EmptyBlock title="Choose a product">Select a product to inspect its movement history.</EmptyBlock> : <MovementsTable key={`${productId}-${from}-${to}`} productId={productId} from={from} to={to} />}{selected?.status === 'archived' && <p className="form-hint">This product is archived; its historical ledger remains available.</p>}</Panel></div>;
}

function downloadCsv(filename, headers, rows) {
  const csvCell = (value) => {
    const text = String(value ?? '');
    const safeText = /^[\t\r=+@-]/.test(text) ? `'${text}` : text;
    return `"${safeText.replaceAll('"', '""')}"`;
  };
  const contents = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url);
}

export function WorkspacePlaceholderPage({ title, description }) { return <div className="inventory-page"><PageHeading eyebrow="Workspace" title={title} description={description} /><EmptyBlock title="This workspace is ready">Choose a section from the navigation.</EmptyBlock></div>; }

export function NotFoundPage() { return <div className="inventory-page"><EmptyBlock title="We couldn’t find that page">The requested workspace page does not exist.</EmptyBlock><Link className="button button-primary" to="/dashboard">Go to dashboard</Link></div>; }
