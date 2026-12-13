import { Category, Product, StockMovement } from '../models/index.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const FAST_MOVING_MIN_ISSUES = 3;
const FAST_MOVING_LIMIT = 5;
const RECOMMENDATION_LIMIT = 10;
const RECENT_MOVEMENT_LIMIT = 10;

function utcStartOfDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function formatDay(date) {
  return date.toISOString().slice(0, 10);
}

function createTrendDays(days, grouped) {
  const byDay = new Map(grouped.map((item) => [item.date, item]));
  const today = utcStartOfDay(new Date());
  const firstDay = new Date(today.getTime() - (days - 1) * DAY_MS);
  return Array.from({ length: days }, (_, index) => {
    const date = formatDay(new Date(firstDay.getTime() + index * DAY_MS));
    const actual = byDay.get(date);
    return {
      date,
      movementCount: actual?.movementCount ?? 0,
      receivedUnits: actual?.receivedUnits ?? 0,
      issuedUnits: actual?.issuedUnits ?? 0,
      adjustmentDelta: actual?.adjustmentDelta ?? 0,
      netUnits: actual?.netUnits ?? 0,
    };
  });
}

async function getProductSummary(userId) {
  const [result = {}] = await Product.aggregate([
    { $match: { userId, status: 'active' } },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalActiveProducts: { $sum: 1 },
              totalUnitsInStock: { $sum: '$currentStock' },
              lowStockProducts: { $sum: { $cond: [{ $and: [{ $gt: ['$currentStock', 0] }, { $lte: ['$currentStock', '$reorderThreshold'] }] }, 1, 0] } },
              outOfStockProducts: { $sum: { $cond: [{ $eq: ['$currentStock', 0] }, 1, 0] } },
              inventoryValuation: { $sum: { $multiply: ['$currentStock', '$costPrice'] } },
            },
          },
          { $project: { _id: 0 } },
        ],
        categoryDistribution: [
          {
            $group: {
              _id: '$categoryId',
              productCount: { $sum: 1 },
              totalUnits: { $sum: '$currentStock' },
              inventoryValue: { $sum: { $multiply: ['$currentStock', '$costPrice'] } },
            },
          },
          {
            $lookup: {
              from: Category.collection.name,
              let: { categoryId: '$_id' },
              pipeline: [
                { $match: { $expr: { $and: [{ $eq: ['$_id', '$$categoryId'] }, { $eq: ['$userId', userId] }] } } },
                { $project: { name: 1, status: 1 } },
              ],
              as: 'category',
            },
          },
          { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 0,
              categoryId: '$_id',
              name: { $ifNull: ['$category.name', 'Uncategorized'] },
              categoryStatus: { $ifNull: ['$category.status', null] },
              productCount: 1,
              totalUnits: 1,
              inventoryValue: 1,
            },
          },
          { $sort: { inventoryValue: -1, name: 1 } },
        ],
        recommendations: [
          {
            $match: {
              $expr: {
                $and: [
                  { $lte: ['$currentStock', '$reorderThreshold'] },
                  { $lt: ['$currentStock', '$targetStock'] },
                ],
              },
            },
          },
          { $addFields: { recommendedQuantity: { $subtract: ['$targetStock', '$currentStock'] } } },
          { $sort: { currentStock: 1, name: 1, _id: 1 } },
          { $limit: RECOMMENDATION_LIMIT },
          {
            $project: {
              _id: 1, name: 1, sku: 1, categoryId: 1, currentStock: 1,
              reorderThreshold: 1, targetStock: 1, recommendedQuantity: 1,
            },
          },
        ],
        recommendationCount: [
          {
            $match: {
              $expr: {
                $and: [
                  { $lte: ['$currentStock', '$reorderThreshold'] },
                  { $lt: ['$currentStock', '$targetStock'] },
                ],
              },
            },
          },
          { $count: 'count' },
        ],
      },
    },
  ]);

  return {
    summary: result.summary?.[0] ?? {
      totalActiveProducts: 0,
      totalUnitsInStock: 0,
      lowStockProducts: 0,
      outOfStockProducts: 0,
      inventoryValuation: 0,
    },
    categoryDistribution: result.categoryDistribution ?? [],
    reorderRecommendations: {
      items: result.recommendations ?? [],
      total: result.recommendationCount?.[0]?.count ?? 0,
      limit: RECOMMENDATION_LIMIT,
    },
  };
}

async function getMovementTrend(userId, start, days) {
  const grouped = await StockMovement.aggregate([
    { $match: { userId, createdAt: { $gte: start } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } },
        movementCount: { $sum: 1 },
        receivedUnits: { $sum: { $cond: [{ $eq: ['$type', 'receive'] }, '$quantity', 0] } },
        issuedUnits: { $sum: { $cond: [{ $eq: ['$type', 'issue'] }, '$quantity', 0] } },
        adjustmentDelta: { $sum: { $cond: [{ $eq: ['$type', 'adjustment'] }, '$quantity', 0] } },
        netUnits: {
          $sum: {
            $switch: {
              branches: [
                { case: { $eq: ['$type', 'receive'] }, then: '$quantity' },
                { case: { $eq: ['$type', 'issue'] }, then: { $multiply: ['$quantity', -1] } },
              ],
              default: '$quantity',
            },
          },
        },
      },
    },
    {
      $project: {
        _id: 0, date: '$_id', movementCount: 1, receivedUnits: 1,
        issuedUnits: 1, adjustmentDelta: 1, netUnits: 1,
      },
    },
    { $sort: { date: 1 } },
  ]);
  return createTrendDays(days, grouped);
}

async function getFastMovingProducts(userId, start) {
  const volumes = await StockMovement.aggregate([
    { $match: { userId, type: 'issue', createdAt: { $gte: start } } },
    {
      $group: {
        _id: '$productId',
        issueCount: { $sum: 1 },
        unitsIssued: { $sum: '$quantity' },
      },
    },
    { $match: { issueCount: { $gte: FAST_MOVING_MIN_ISSUES } } },
    { $sort: { unitsIssued: -1, issueCount: -1, _id: 1 } },
    { $limit: FAST_MOVING_LIMIT },
  ]);
  if (volumes.length === 0) return { minimumIssueCount: FAST_MOVING_MIN_ISSUES, items: [] };

  const products = await Product.find({
    _id: { $in: volumes.map(({ _id }) => _id) },
    userId,
    status: 'active',
  }).select('_id name sku unit currentStock').lean();
  const byId = new Map(products.map((product) => [String(product._id), product]));
  return {
    minimumIssueCount: FAST_MOVING_MIN_ISSUES,
    items: volumes.flatMap((volume) => {
      const product = byId.get(String(volume._id));
      return product ? [{ ...product, issueCount: volume.issueCount, unitsIssued: volume.unitsIssued }] : [];
    }),
  };
}

export async function getDashboard(userId, days = 30) {
  const today = utcStartOfDay(new Date());
  const start = new Date(today.getTime() - (days - 1) * DAY_MS);
  const [inventory, movementTrend, recentMovements, fastMovingProducts] = await Promise.all([
    getProductSummary(userId),
    getMovementTrend(userId, start, days),
    StockMovement.find({ userId }).select('-userId').sort({ createdAt: -1, _id: -1 }).limit(RECENT_MOVEMENT_LIMIT).lean(),
    getFastMovingProducts(userId, start),
  ]);

  return {
    summary: inventory.summary,
    categoryDistribution: inventory.categoryDistribution,
    movementTrend: { days, items: movementTrend },
    recentMovements,
    reorderRecommendations: inventory.reorderRecommendations,
    fastMovingProducts: { days, ...fastMovingProducts },
  };
}
