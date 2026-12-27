import { AddResponseDto, DeleteResponseDto, UpdateResponseDto } from './response.dto';

export const added = (id: number): AddResponseDto =>
  Object.assign(new AddResponseDto(), { id, status: true });

export const updated = (): UpdateResponseDto =>
  Object.assign(new UpdateResponseDto(), { status: true });

export const deleted = (): DeleteResponseDto =>
  Object.assign(new DeleteResponseDto(), { status: true });
