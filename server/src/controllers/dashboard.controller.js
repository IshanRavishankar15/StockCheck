import { getDashboard } from '../services/dashboard.service.js';

export async function dashboard(request, response) {
  const result = await getDashboard(request.user._id, request.validated.query.days);
  return response.status(200).json({ data: result });
}
