import mongoose from 'mongoose';

const integerValidator = (value) => Number.isSafeInteger(value);

const stockMovementSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productNameSnapshot: { type: String, required: true, trim: true, maxlength: 160 },
    skuSnapshot: { type: String, required: true, trim: true, uppercase: true, maxlength: 64 },
    type: { type: String, enum: ['receive', 'issue', 'adjustment'], required: true },
    quantity: {
      type: Number,
      required: true,
      validate: [integerValidator, 'Quantity must be a safe integer.'],
    },
    previousStock: {
      type: Number,
      required: true,
      min: 0,
      validate: [integerValidator, 'Previous stock must be a nonnegative safe integer.'],
    },
    resultingStock: {
      type: Number,
      required: true,
      min: 0,
      validate: [integerValidator, 'Resulting stock must be a nonnegative safe integer.'],
    },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

stockMovementSchema.pre('validate', function validateMovementDelta() {
  if (this.type === 'adjustment' && this.quantity === 0) {
    this.invalidate('quantity', 'Adjustment quantity must be nonzero.');
  }
  if ((this.type === 'receive' || this.type === 'issue') && this.quantity <= 0) {
    this.invalidate('quantity', 'Receive and issue quantities must be positive.');
  }
});

stockMovementSchema.index(
  { userId: 1, productId: 1, createdAt: -1 },
  { name: 'movement_user_product_date' },
);
stockMovementSchema.index({ userId: 1, createdAt: -1 }, { name: 'movement_user_date' });

export const StockMovement = mongoose.model('StockMovement', stockMovementSchema);
