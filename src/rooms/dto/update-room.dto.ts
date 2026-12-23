import { PartialType, PickType } from '@nestjs/swagger';
import { CreateRoomDto } from './create-room.dto';

export class UpdateRoomDto extends PartialType(PickType(CreateRoomDto, ['number', 'floor'] as const)) { }
