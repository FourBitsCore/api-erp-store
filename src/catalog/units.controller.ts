import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { SkipCompany } from '../common/decorators/skip-company.decorator';
import { ListUnitsDto } from './dto/list-units.dto';
import { UnitsService } from './units.service';

@SkipCompany()
@Controller('units')
export class UnitsController {
  constructor(private readonly unitsService: UnitsService) {}

  @Get()
  async list(@Query() dto: ListUnitsDto) {
    return this.unitsService.list(dto);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.unitsService.findOne(id);
  }
}
