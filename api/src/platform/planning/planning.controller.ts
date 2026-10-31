import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { PlatformAuthGuard } from '../auth/platform-auth.guard';
import { CurrentUser, type PlatformPrincipal } from '../auth/platform-user.decorator';
import { PlanningService } from './planning.service';
import { FilePlanningDto, ImportGuestsDto, RespondPlanningDto, SavePlanningDto } from './planning.dto';
@Controller('platform/planning')
@UseGuards(PlatformAuthGuard)
export class PlanningController {
  constructor(private readonly planning: PlanningService) {}
  @Get() list(@CurrentUser() user: PlatformPrincipal,@Query('tenantId',new ParseUUIDPipe({optional:true})) tenantId?: string) {return this.planning.list(user,tenantId);}
  @Post() create(@CurrentUser() user: PlatformPrincipal,@Body() dto: SavePlanningDto) {return this.planning.save(user,dto);}
  @Patch(':id') update(@CurrentUser() user: PlatformPrincipal,@Param('id',ParseUUIDPipe) id: string,@Body() dto: SavePlanningDto) {return this.planning.save(user,dto,id);}
  @Delete(':id') remove(@CurrentUser() user: PlatformPrincipal,@Param('id',ParseUUIDPipe) id: string,@Query('version',ParseIntPipe) version: number) {return this.planning.remove(user,id,version);}
  @Post(':id/respond') respond(@CurrentUser() user: PlatformPrincipal,@Param('id',ParseUUIDPipe) id: string,@Body() dto: RespondPlanningDto) {return this.planning.respond(user,id,dto);}
  @Post('weddings/:id/checklist') checklist(@CurrentUser() user: PlatformPrincipal,@Param('id',ParseUUIDPipe) id: string) {return this.planning.seedChecklist(user,id);}
  @Post('guests/import') importGuests(@CurrentUser() user: PlatformPrincipal,@Body() dto: ImportGuestsDto) {return this.planning.importGuests(user,dto.tenantId,dto.csv);}
  @Post('files/upload')
  @UseInterceptors(FileInterceptor('file',{storage:memoryStorage(),limits:{fileSize:10*1024*1024,files:1}}))
  upload(@CurrentUser() user: PlatformPrincipal,@Body() dto: FilePlanningDto,@UploadedFile() file?: Express.Multer.File) {return this.planning.upload(user,dto,file);}
  @Get('files/:id/download')
  async download(@CurrentUser() user: PlatformPrincipal,@Param('id',ParseUUIDPipe) id: string,@Res() response: Response) {
    const file=await this.planning.download(user,id);
    response.setHeader('Content-Type',file.mime);response.setHeader('Cache-Control','private, no-store');
    response.setHeader('X-Content-Type-Options','nosniff');response.setHeader('Content-Disposition',`attachment; filename="${file.name}"`);
    response.send(file.buffer);
  }
}
