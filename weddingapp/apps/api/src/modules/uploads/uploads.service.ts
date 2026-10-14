import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ModerationStatus } from '../../common/enums';
import { GuestUploadEntity } from '../../database/entities';
import { CreateUploadDto, ModerateUploadDto } from './dto/upload.dto';
@Injectable()
export class UploadsService {
  constructor(@InjectRepository(GuestUploadEntity) private readonly repo: Repository<GuestUploadEntity>) {}
  list() { return this.repo.find({ order: { createdAt: 'DESC' } }); }
  listApproved() { return this.repo.find({ where: { status: ModerationStatus.Approved }, order: { createdAt: 'DESC' } }); }
  findOne(id: string) { return this.repo.findOne({ where: { id } }); }
  create(dto: CreateUploadDto) { return this.repo.save(this.repo.create({ ...dto, status: ModerationStatus.Pending })); }
  async moderate(id: string, dto: ModerateUploadDto) {
    const upload = await this.repo.findOne({ where: { id } });
    if (!upload) throw new NotFoundException('Upload not found');
    upload.status = dto.status === 'approved' ? ModerationStatus.Approved : ModerationStatus.Rejected;
    upload.moderatedBy = dto.moderatedBy;
    return this.repo.save(upload);
  }
  async remove(id: string) {
    const upload = await this.repo.findOne({ where: { id } });
    if (!upload) throw new NotFoundException('Upload not found');
    await this.repo.remove(upload);
    return { deleted: true };
  }
}
