import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const newsletterSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  },
  { timestamps: true },
);

export type NewsletterSubscriber = InferSchemaType<typeof newsletterSchema>;
export type NewsletterSubscriberDoc = HydratedDocument<NewsletterSubscriber>;
export const NewsletterModel = model('NewsletterSubscriber', newsletterSchema);
