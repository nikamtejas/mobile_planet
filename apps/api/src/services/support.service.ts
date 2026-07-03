import { ApiError } from '../utils/errors';
import { SupportThreadModel, type SupportThreadDoc } from '../models/support-thread.model';
import type {
  SupportMessageDto,
  SupportSender,
  SupportThreadDto,
  SupportThreadSummaryDto,
} from '@mobile-planet/types';

interface MsgSub {
  _id: unknown;
  sender: SupportSender;
  body: string;
  createdAt: Date;
}
interface MsgInput {
  sender: SupportSender;
  body: string;
  staffId?: string;
  createdAt?: Date;
}
interface Timestamps {
  createdAt: Date;
  updatedAt: Date;
}

function messages(t: SupportThreadDoc): MsgSub[] {
  return t.messages as unknown as MsgSub[];
}
function pushMessage(t: SupportThreadDoc, m: MsgInput): void {
  (t.messages as unknown as MsgInput[]).push(m);
}

function toMessageDto(m: MsgSub): SupportMessageDto {
  return { id: String(m._id), sender: m.sender, body: m.body, createdAt: m.createdAt.toISOString() };
}

function toThreadDto(t: SupportThreadDoc): SupportThreadDto {
  const ts = t as unknown as Timestamps;
  return {
    id: String(t._id),
    status: t.status as 'open' | 'closed',
    messages: messages(t).map(toMessageDto),
    createdAt: ts.createdAt.toISOString(),
    updatedAt: ts.updatedAt.toISOString(),
  };
}

function toSummaryDto(t: SupportThreadDoc): SupportThreadSummaryDto {
  const u = t.userId as unknown as {
    _id: unknown;
    name?: string;
    mobile?: string;
    email?: string;
  } | null;
  const msgs = messages(t);
  const last = msgs[msgs.length - 1];
  const ts = t as unknown as Timestamps;
  return {
    id: String(t._id),
    status: t.status as 'open' | 'closed',
    customer: {
      id: String(u?._id ?? ''),
      ...(u?.name ? { name: u.name } : {}),
      ...(u?.mobile ? { mobile: u.mobile } : {}),
      ...(u?.email ? { email: u.email } : {}),
    },
    ...(last
      ? { lastMessage: { sender: last.sender, body: last.body, createdAt: last.createdAt.toISOString() } }
      : {}),
    messageCount: msgs.length,
    updatedAt: ts.updatedAt.toISOString(),
  };
}

/** Every customer has exactly one thread; create on first access (upsert-safe). */
async function getOrCreateThread(userId: string): Promise<SupportThreadDoc> {
  const t = await SupportThreadModel.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId } },
    { upsert: true, new: true },
  );
  if (!t) throw new ApiError(500, 'SUPPORT_THREAD_FAILED', 'Could not open support thread');
  return t;
}

/* ------------------------------- Customer ------------------------------- */

export async function getUserThread(userId: string): Promise<SupportThreadDto> {
  return toThreadDto(await getOrCreateThread(userId));
}

export async function addUserMessage(userId: string, body: string): Promise<SupportThreadDto> {
  const t = await getOrCreateThread(userId);
  pushMessage(t, { sender: 'user', body });
  t.status = 'open';
  await t.save();
  return toThreadDto(t);
}

/** Post a staff-side note into a customer's thread by user id (used by system
 *  flows like return updates, so the conversation lives in one place). */
export async function addStaffMessageForUser(
  userId: string,
  body: string,
  staffId?: string,
): Promise<void> {
  const t = await getOrCreateThread(userId);
  pushMessage(t, { sender: 'staff', body, ...(staffId ? { staffId } : {}) });
  t.status = 'open';
  await t.save();
}

/* -------------------------------- Staff --------------------------------- */

export async function listThreads(): Promise<SupportThreadSummaryDto[]> {
  const threads = await SupportThreadModel.find()
    .sort({ updatedAt: -1 })
    .limit(200)
    .populate('userId', 'name mobile email');
  return threads.map(toSummaryDto);
}

export async function getThreadById(id: string): Promise<SupportThreadDto> {
  const t = await SupportThreadModel.findById(id);
  if (!t) throw new ApiError(404, 'SUPPORT_THREAD_NOT_FOUND', 'Support thread not found');
  return toThreadDto(t);
}

export async function addStaffReply(
  id: string,
  staffId: string,
  body: string,
): Promise<SupportThreadDto> {
  const t = await SupportThreadModel.findById(id);
  if (!t) throw new ApiError(404, 'SUPPORT_THREAD_NOT_FOUND', 'Support thread not found');
  pushMessage(t, { sender: 'staff', body, staffId });
  t.status = 'open';
  await t.save();
  return toThreadDto(t);
}

export async function setStatus(id: string, status: 'open' | 'closed'): Promise<SupportThreadDto> {
  const t = await SupportThreadModel.findByIdAndUpdate(id, { $set: { status } }, { new: true });
  if (!t) throw new ApiError(404, 'SUPPORT_THREAD_NOT_FOUND', 'Support thread not found');
  return toThreadDto(t);
}
