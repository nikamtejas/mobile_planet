import type {
  BannerDto,
  BannerInput,
  CmsGroup,
  CmsSectionDto,
  CmsSectionInput,
} from '@mobile-planet/types';
import { ApiError } from '../utils/errors';
import { BannerModel, type BannerDoc } from '../models/banner.model';
import { CmsSectionModel, type CmsSectionDoc } from '../models/cms-section.model';

/* ----------------------------- Banners ----------------------------- */
type BannerLean = BannerDoc & { _id: unknown };

function bannerToDto(b: BannerLean): BannerDto {
  return {
    id: String(b._id),
    title: b.title,
    order: b.order ?? 0,
    active: b.active ?? true,
    ...(b.subtitle ? { subtitle: b.subtitle } : {}),
    ...(b.imageUrl ? { imageUrl: b.imageUrl } : {}),
    ...(b.ctaText ? { ctaText: b.ctaText } : {}),
    ...(b.ctaHref ? { ctaHref: b.ctaHref } : {}),
  };
}

/** Public list: active banners only, ordered. Admin list: everything. */
export async function listBanners(activeOnly = false): Promise<BannerDto[]> {
  const filter = activeOnly ? { active: true } : {};
  const rows = (await BannerModel.find(filter).sort({ order: 1, createdAt: 1 }).lean()) as BannerLean[];
  return rows.map(bannerToDto);
}

export async function createBanner(input: BannerInput): Promise<BannerDto> {
  const doc = await BannerModel.create(input);
  return bannerToDto(doc.toObject() as BannerLean);
}

export async function updateBanner(id: string, input: Partial<BannerInput>): Promise<BannerDto> {
  const doc = await BannerModel.findByIdAndUpdate(id, input, { new: true, runValidators: true });
  if (!doc) throw new ApiError(404, 'BANNER_NOT_FOUND', 'Banner not found');
  return bannerToDto(doc.toObject() as BannerLean);
}

export async function deleteBanner(id: string): Promise<void> {
  const doc = await BannerModel.findByIdAndDelete(id);
  if (!doc) throw new ApiError(404, 'BANNER_NOT_FOUND', 'Banner not found');
}

/* ----------------------------- Sections ----------------------------- */
type SectionLean = CmsSectionDoc & { _id: unknown };

function sectionToDto(s: SectionLean): CmsSectionDto {
  return {
    id: String(s._id),
    group: s.group as CmsGroup,
    title: s.title,
    query: s.query,
    order: s.order ?? 0,
    active: s.active ?? true,
    ...(s.subtitle ? { subtitle: s.subtitle } : {}),
  };
}

export async function listSections(group?: CmsGroup, activeOnly = false): Promise<CmsSectionDto[]> {
  const filter: Record<string, unknown> = {};
  if (group) filter.group = group;
  if (activeOnly) filter.active = true;
  const rows = (await CmsSectionModel.find(filter)
    .sort({ group: 1, order: 1 })
    .lean()) as SectionLean[];
  return rows.map(sectionToDto);
}

export async function createSection(input: CmsSectionInput): Promise<CmsSectionDto> {
  const doc = await CmsSectionModel.create(input);
  return sectionToDto(doc.toObject() as SectionLean);
}

export async function updateSection(
  id: string,
  input: Partial<CmsSectionInput>,
): Promise<CmsSectionDto> {
  const doc = await CmsSectionModel.findByIdAndUpdate(id, input, {
    new: true,
    runValidators: true,
  });
  if (!doc) throw new ApiError(404, 'SECTION_NOT_FOUND', 'Section not found');
  return sectionToDto(doc.toObject() as SectionLean);
}

export async function deleteSection(id: string): Promise<void> {
  const doc = await CmsSectionModel.findByIdAndDelete(id);
  if (!doc) throw new ApiError(404, 'SECTION_NOT_FOUND', 'Section not found');
}
