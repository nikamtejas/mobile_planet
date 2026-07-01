import { Router } from 'express';
import { addressInputSchema, addressUpdateSchema } from '@mobile-planet/types';
import type { AddressDto, AddressInput } from '@mobile-planet/types';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { ApiError } from '../utils/errors';
import type { AccessTokenPayload } from '../services/token.service';
import { AddressModel, type AddressDoc } from '../models/address.model';

export const addressRouter = Router();
addressRouter.use(requireAuth);

function uid(res: { locals: Record<string, unknown> }): string {
  return (res.locals.auth as AccessTokenPayload).sub;
}

function toDto(a: AddressDoc): AddressDto {
  return {
    id: String(a._id),
    name: a.name,
    phone: a.phone,
    line1: a.line1,
    city: a.city,
    state: a.state,
    pincode: a.pincode,
    isDefault: a.isDefault ?? false,
    ...(a.line2 ? { line2: a.line2 } : {}),
  };
}

addressRouter.get('/', async (_req, res, next) => {
  try {
    const list = await AddressModel.find({ userId: uid(res) }).sort({ isDefault: -1, updatedAt: -1 });
    res.json({ data: list.map(toDto) });
  } catch (err) {
    next(err);
  }
});

addressRouter.post('/', validateBody(addressInputSchema), async (_req, res, next) => {
  try {
    const userId = uid(res);
    const body = res.locals.validatedBody as AddressInput;
    if (body.isDefault) await AddressModel.updateMany({ userId }, { $set: { isDefault: false } });
    const created = await AddressModel.create({ ...body, userId });
    res.status(201).json({ data: toDto(created) });
  } catch (err) {
    next(err);
  }
});

addressRouter.patch('/:id', validateBody(addressUpdateSchema), async (req, res, next) => {
  try {
    const userId = uid(res);
    const body = res.locals.validatedBody as Partial<AddressInput>;
    if (body.isDefault) await AddressModel.updateMany({ userId }, { $set: { isDefault: false } });
    const updated = await AddressModel.findOneAndUpdate(
      { _id: req.params.id, userId },
      { $set: body },
      { new: true },
    );
    if (!updated) throw new ApiError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
    res.json({ data: toDto(updated) });
  } catch (err) {
    next(err);
  }
});

addressRouter.delete('/:id', async (req, res, next) => {
  try {
    const del = await AddressModel.findOneAndDelete({ _id: req.params.id, userId: uid(res) });
    if (!del) throw new ApiError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
