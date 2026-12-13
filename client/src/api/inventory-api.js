import { apiRequest } from './http.js';

const queryString = (params) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  });
  return query.size ? `?${query}` : '';
};

export const inventoryApi = {
  dashboard: (days = 30, options) => apiRequest(`/api/v1/dashboard?days=${days}`, options),
  products: (params = {}, options) => apiRequest(`/api/v1/products${queryString(params)}`, options),
  product: (id, options) => apiRequest(`/api/v1/products/${id}`, options),
  createProduct: (body) => apiRequest('/api/v1/products', { method: 'POST', body }),
  updateProduct: (id, body) => apiRequest(`/api/v1/products/${id}`, { method: 'PATCH', body }),
  archiveProduct: (id) => apiRequest(`/api/v1/products/${id}/archive`, { method: 'POST' }),
  categories: (params = {}, options) => apiRequest(`/api/v1/categories${queryString(params)}`, options),
  createCategory: (body) => apiRequest('/api/v1/categories', { method: 'POST', body }),
  updateCategory: (id, body) => apiRequest(`/api/v1/categories/${id}`, { method: 'PATCH', body }),
  archiveCategory: (id) => apiRequest(`/api/v1/categories/${id}/archive`, { method: 'POST' }),
  movements: (id, params = {}, options) => apiRequest(`/api/v1/products/${id}/movements${queryString(params)}`, options),
  recordMovement: (id, body) => apiRequest(`/api/v1/products/${id}/movements`, { method: 'POST', body }),
};
