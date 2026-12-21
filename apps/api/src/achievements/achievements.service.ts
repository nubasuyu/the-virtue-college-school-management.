import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAchievementDto } from './achievements.controller';
import { v2 as cloudinary } from 'cloudinary';

@Injectable()
export class AchievementsService {
  constructor(private prisma: PrismaService) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
  }

  async uploadImage(file: Express.Multer.File): Promise<string> {
    // Convert buffer to base64 data URI (no streamifier needed!)
    const b64 = Buffer.from(file.buffer).toString('base64');
    const dataURI = `data:${file.mimetype};base64,${b64}`;
    
    const result = await cloudinary.uploader.upload(dataURI, {
      folder: 'tvc-achievements',
    });
    
    return result.secure_url;
  }

  create(createAchievementDto: CreateAchievementDto) {
    return this.prisma.achievement.create({ data: createAchievementDto });
  }

  findAll() {
    return this.prisma.achievement.findMany({ orderBy: { createdAt: 'desc' } });
  }

  remove(id: string) {
    return this.prisma.achievement.delete({ where: { id } });
  }
}