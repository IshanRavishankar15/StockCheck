import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 64,
      set: (value) => (typeof value === 'string' ? value.trim().toUpperCase() : value),
    },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    supplier: { type: String, trim: true, maxlength: 160, default: '' },
    unit: { type: String, required: true, trim: true, maxlength: 40 },
    costPrice: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isFinite, message: 'Cost price must be a finite number.' },
    },
    currentStock: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: { validator: Number.isSafeInteger, message: 'Current stock must be a safe integer.' },
    },
    reorderThreshold: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Reorder threshold must be an integer.' },
    },
    targetStock: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Target stock must be an integer.' },
    },
    status: { type: String, enum: ['active', 'archived'], default: 'active', required: true },
  },
  { timestamps: true, versionKey: false },
);

productSchema.pre('validate', function validateTargetStock() {
  if (this.targetStock < this.reorderThreshold) {
    this.invalidate('targetStock', 'Target stock must be at least the reorder threshold.');
  }
});

productSchema.index({ userId: 1, sku: 1 }, { unique: true, name: 'product_user_sku_unique' });
productSchema.index({ userId: 1, status: 1, name: 1 }, { name: 'product_user_status_name' });
productSchema.index({ userId: 1, categoryId: 1, status: 1 }, { name: 'product_user_category_status' });
productSchema.index({ userId: 1, currentStock: 1 }, { name: 'product_user_stock' });

export const Product = mongoose.model('Product', productSchema);
