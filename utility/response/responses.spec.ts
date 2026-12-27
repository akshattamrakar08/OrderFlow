import { instanceToPlain } from 'class-transformer';
import { added, AddResponseDto, deleted, DeleteResponseDto, updated, UpdateResponseDto } from '.';

describe('standard responses', () => {
  it('add answers with the new id, as a string on the wire, and status true', () => {
    const response = added(90_000_000_000_001);
    expect(response).toBeInstanceOf(AddResponseDto);
    expect(instanceToPlain(response)).toEqual({ id: '90000000000001', status: true });
  });

  it('update answers with the status only', () => {
    expect(updated()).toBeInstanceOf(UpdateResponseDto);
    expect(instanceToPlain(updated())).toEqual({ status: true });
  });

  it('delete answers with the status only', () => {
    expect(deleted()).toBeInstanceOf(DeleteResponseDto);
    expect(instanceToPlain(deleted())).toEqual({ status: true });
  });
});
