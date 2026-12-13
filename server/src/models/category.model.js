import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    normalizedName: { type: String, required: true, select: false },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    status: { type: String, enum: ['active', 'archived'], default: 'active', required: true },
  },
  { timestamps: true, versionKey: false },
);

categorySchema.pre('validate', function normalizeCategoryName() {
  if (this.name) this.normalizedName = this.name.trim().toLowerCase();
});

categorySchema.index(
  { userId: 1, normalizedName: 1 },
  { unique: true, name: 'category_user_name_unique' },
);
categorySchema.index({ userId: 1, status: 1, name: 1 }, { name: 'category_user_status_name' });

export const Category = mongoose.model('Category', categorySchema);
