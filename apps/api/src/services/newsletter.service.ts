import { NewsletterModel } from '../models/newsletter.model';

/** Idempotent newsletter opt-in. */
export async function subscribe(email: string): Promise<void> {
  await NewsletterModel.updateOne(
    { email: email.toLowerCase() },
    { $setOnInsert: { email: email.toLowerCase() } },
    { upsert: true },
  );
}
